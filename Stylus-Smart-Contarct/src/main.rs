#![cfg_attr(not(feature = "export-abi"), no_main)]

#[cfg(not(any(test, feature = "export-abi")))]
#[no_mangle]
pub extern "C" fn main() {}

#[cfg(feature = "export-abi")]
fn main() {
    mlaas_platform::print_from_args();
}