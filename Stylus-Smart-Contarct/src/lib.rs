#![cfg_attr(not(feature = "export-abi"), no_main)]
extern crate alloc;

use alloc::{string::String, vec::Vec};
use stylus_sdk::{
    alloy_primitives::{Address, U256, Uint, FixedBytes, hex},
    alloy_sol_types::{sol, SolError},
    prelude::*,
    msg, block, evm, call, contract,
};


sol_storage! {
    #[entrypoint]
    pub struct MLaaSPlatform {
        mapping(address => Subscription) subscriptions;
        uint256[3] plan_prices;
        mapping(uint256 => Model) models;
        mapping(address => mapping(uint256 => uint256)) user_credits;
        mapping(uint256 => mapping(address => bool)) api_key_generated;
        mapping(address => bool) backend_operators;
        mapping(address => uint256) uploader_total_earnings;
        uint256 platform_fee_percent;
        uint256 model_counter;
        address owner;
        bool initialized;
    }

    pub struct Subscription {
        uint8 plan;
        uint256 expiry;
    }

    pub struct Model {
        address uploader;
        uint256 credit_price;
        string ipfs_cid;
        uint256 credits_sold;
        uint256 earnings;
    }
}


sol! {
    error AlreadyInitialized();
    error NotOwner();
    error NotAuthorizedBackend();
    error InvalidPlan();
    error IncorrectPayment();
    error InsufficientPayment();
    error ModelNotFound();
    error InvalidFee();
    error InvalidUploadFee();
    error TransferFailed();
}


sol! {
    event Subscribed(address indexed user, uint8 plan, uint256 expiry);
    event PlanUpdated(uint8 plan, uint256 new_price);

    event ModelUploaded(uint256 indexed model_id, address indexed uploader, uint256 credit_price, string ipfs_cid);
    event CreditsPurchased(address indexed buyer, uint256 indexed model_id, uint256 amount, uint256 credits);
    event BackendOperatorUpdated(address indexed operator, bool status);
    event ApiKeyGenerated(uint256 indexed model_id, address indexed user);
}

const DURATION: u64 = 30 * 24 * 60 * 60;
const UPLOAD_FEE: U256 = U256::from_limbs([1_000_000_000_000_000u64, 0, 0, 0]); // 0.1 ETH


#[public]
impl MLaaSPlatform {

    pub fn init(&mut self) -> Result<(), Vec<u8>> {
        if self.initialized.get() {
            return Err(AlreadyInitialized {}.abi_encode());
        }

        let caller = msg::sender();
        self.owner.set(caller);
        self.backend_operators.setter(caller).set(true);
        self.platform_fee_percent.set(U256::from(10));
        self.model_counter.set(U256::from(0));

        self.plan_prices.setter(0).unwrap().set(U256::from(20_000_000_000_000_000u64));  // 0.02 ETH
        self.plan_prices.setter(1).unwrap().set(U256::from(50_000_000_000_000_000u64));  // 0.05 ETH
        self.plan_prices.setter(2).unwrap().set(U256::from(100_000_000_000_000_000u64)); // 0.1 ETH

        self.initialized.set(true);

        Ok(())
    }

   
    pub fn set_backend_operator(&mut self, operator: Address, status: bool) -> Result<(), Vec<u8>> {
        self.only_owner()?;
        self.backend_operators.setter(operator).set(status);
        evm::log(BackendOperatorUpdated { operator, status });
        Ok(())
    }


#[payable]
pub fn upload_model(&mut self, credit_price: U256, ipfs_cid: Vec<u8>) -> Result<U256, Vec<u8>> {
    if msg::value() < UPLOAD_FEE {
        return Err(InvalidUploadFee {}.abi_encode());
    }

    let model_id = self.model_counter.get();
    let uploader = msg::sender();

    let mut model = self.models.setter(model_id);
    model.uploader.set(uploader);
    model.credit_price.set(credit_price);
    model.ipfs_cid.0.set_bytes(&ipfs_cid);
    model.credits_sold.set(U256::ZERO);
    model.earnings.set(U256::ZERO);

    self.model_counter.set(model_id + U256::from(1));

    call::transfer_eth(self.owner.get(), msg::value())
        .map_err(|_| TransferFailed {}.abi_encode())?;


    evm::log(ModelUploaded {
        model_id,
        uploader,
        credit_price,
        ipfs_cid: String::from_utf8_lossy(&ipfs_cid).to_string(),
    });

    Ok(model_id)
} 
    #[payable]
    pub fn purchase_credits(&mut self, model_id: U256, credit_count: U256) -> Result<(), Vec<u8>> {
        
        let model = self.models.getter(model_id);
        let uploader = model.uploader.get();
        let credit_price = model.credit_price.get();
        let current_credits_sold = model.credits_sold.get();
        let current_earnings = model.earnings.get();

        if uploader == Address::ZERO {
            return Err(ModelNotFound {}.abi_encode());
        }

        let total_cost = credit_count * credit_price;

        if msg::value() < total_cost {
            return Err(InsufficientPayment {}.abi_encode());
        }

        let fee_percent = self.platform_fee_percent.get();
        let platform_fee = (total_cost * fee_percent) / U256::from(100);
        let uploader_share = total_cost - platform_fee;

      
        call::transfer_eth(uploader, uploader_share)
            .map_err(|_| TransferFailed {}.abi_encode())?;

        let owner = self.owner.get();
        call::transfer_eth(owner, platform_fee)
            .map_err(|_| TransferFailed {}.abi_encode())?;

      
        let mut model_mut = self.models.setter(model_id);
        model_mut.credits_sold.set(current_credits_sold + credit_count);
        model_mut.earnings.set(current_earnings + uploader_share);

        let uploader_earnings = self.uploader_total_earnings.get(uploader);
        self.uploader_total_earnings
            .setter(uploader)
            .set(uploader_earnings + uploader_share);

        let buyer = msg::sender();
        let buyer_credits = self.user_credits.getter(buyer).get(model_id);
        self.user_credits
            .setter(buyer)
            .setter(model_id)
            .set(buyer_credits + credit_count);

        evm::log(CreditsPurchased {
            buyer,
            model_id,
            amount: msg::value(),
            credits: credit_count,
        });

        Ok(())
    }

   
    pub fn set_platform_fee(&mut self, new_fee: U256) -> Result<(), Vec<u8>> {
        self.only_owner()?;
        if new_fee > U256::from(25) {
            return Err(InvalidFee {}.abi_encode());
        }
        self.platform_fee_percent.set(new_fee);
        Ok(())
    }

   
    pub fn set_api_key_generated(&mut self, model_id: U256, user: Address) -> Result<(), Vec<u8>> {
        self.only_backend()?;
        self.api_key_generated.setter(model_id).setter(user).set(true);
        evm::log(ApiKeyGenerated { model_id, user });
        Ok(())
    }

    
    #[payable]
    pub fn subscribe(&mut self, plan_id: u8) -> Result<(), Vec<u8>> {
        if plan_id >= 3 {
            return Err(InvalidPlan {}.abi_encode());
        }

        let plan_price = self.plan_prices.getter(plan_id as usize).unwrap().get();
        if msg::value() != plan_price {
            return Err(IncorrectPayment {}.abi_encode());
        }

        let caller = msg::sender();
        let mut sub = self.subscriptions.setter(caller);
        let current_expiry = sub.expiry.get();
        let now = U256::from(block::timestamp());

        let start = if now > current_expiry { now } else { current_expiry };
        let new_expiry = start + U256::from(DURATION);

        sub.plan.set(Uint::<8, 1>::from(plan_id));
        sub.expiry.set(new_expiry);

        evm::log(Subscribed {
            user: caller,
            plan: plan_id,
            expiry: new_expiry,
        });

        Ok(())
    }

    pub fn update_plan_price(&mut self, plan_id: u8, new_price: U256) -> Result<(), Vec<u8>> {
        self.only_owner()?;
        if plan_id >= 3 {
            return Err(InvalidPlan {}.abi_encode());
        }
        self.plan_prices.setter(plan_id as usize).unwrap().set(new_price);
        evm::log(PlanUpdated { plan: plan_id, new_price });
        Ok(())
    }

    pub fn withdraw(&mut self) -> Result<(), Vec<u8>> {
        self.only_owner()?;
        let owner = self.owner.get();
        let balance = contract::balance();
        call::transfer_eth(owner, balance)
            .map_err(|_| TransferFailed {}.abi_encode())?;
        Ok(())
    }

   
    pub fn has_api_key(&self, model_id: U256, user: Address) -> bool {
        self.api_key_generated.getter(model_id).get(user)
    }


    pub fn is_backend_operator(&self, operator: Address) -> bool {
    self.backend_operators.get(operator)
}


    pub fn get_credits(&self, user: Address, model_id: U256) -> U256 {
        self.user_credits.getter(user).get(model_id)
    }
    pub fn get_model_stats(&self, model_id: U256) -> (Address, U256, U256, U256) {
    let model = self.models.getter(model_id);
    (
        model.uploader.get(),
        model.credit_price.get(),
        model.credits_sold.get(),
        model.earnings.get(),
    )
    }

    pub fn get_model_cid(&self, model_id: U256) -> String {
    let model = self.models.getter(model_id);
    String::from_utf8_lossy(&model.ipfs_cid.0.get_bytes()).to_string()
}


pub fn get_model_cid_bytes(&self, model_id: U256) -> Vec<u8> {
    let model = self.models.getter(model_id);
    model.ipfs_cid.0.get_bytes()
}

    pub fn get_uploader_earnings(&self, uploader: Address) -> U256 {
        self.uploader_total_earnings.get(uploader)
    }

    pub fn is_active(&self, user: Address) -> bool {
        let expiry = self.subscriptions.getter(user).expiry.get();
        expiry >= U256::from(block::timestamp())
    }

    pub fn get_subscription(&self, user: Address) -> (u8, U256) {
        let sub = self.subscriptions.getter(user);
        (sub.plan.get().to(), sub.expiry.get())
    }

    pub fn remaining_days(&self, user: Address) -> U256 {
        let expiry = self.subscriptions.getter(user).expiry.get();
        let now = U256::from(block::timestamp());
        if expiry < now {
            return U256::from(0);
        }
        (expiry - now) / U256::from(86400)
    }

    pub fn get_owner(&self) -> Address {
        self.owner.get()
    }

    pub fn get_platform_fee(&self) -> U256 {
        self.platform_fee_percent.get()
    }

    pub fn get_model_counter(&self) -> U256 {
        self.model_counter.get()
    }

    pub fn get_plan_prices(&self) -> (U256, U256, U256) {
        (
            self.plan_prices.getter(0).unwrap().get(),
            self.plan_prices.getter(1).unwrap().get(),
            self.plan_prices.getter(2).unwrap().get(),
        )
    }

    
    fn only_owner(&self) -> Result<(), Vec<u8>> {
        if msg::sender() != self.owner.get() {
            return Err(NotOwner {}.abi_encode());
        }
        Ok(())
    }

    fn only_backend(&self) -> Result<(), Vec<u8>> {
        if !self.backend_operators.get(msg::sender()) {
            return Err(NotAuthorizedBackend {}.abi_encode());
        }
        Ok(())
    }
}
