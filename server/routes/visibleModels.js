import express from "express";
import { Model } from "../models/Model.js";
import { ethers, toUtf8String } from "ethers";
import contractABI from "../abi/ModelMarketplace.json" with { type: "json" };

const router = express.Router();


const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;
const PROVIDER_URL = process.env.RPC_URL;

if (!CONTRACT_ADDRESS || !PROVIDER_URL) {
  throw new Error("Please set CONTRACT_ADDRESS and RPC_URL in .env");
}

const provider = new ethers.JsonRpcProvider(PROVIDER_URL);
const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, provider);

router.get("/", async (req, res) => {
  try {
    const count = await contract.getModelCounter();
    console.log("Total models on-chain:", count);

    const blockchainCIDs = [];

    for (let i = 0; i < count; i++) {
      let stats;
      try {
        stats = await contract.getModelStats(i);
      } catch (err) {
        console.warn(`Skipping model ${i}, failed to fetch stats:`, err);
        continue;
      }

      const [uploader, creditPrice] = stats;

  
      if (uploader === "0x0000000000000000000000000000000000000000" || creditPrice.toString() === "0") {
        continue;
      }

     
      let partialCID = "";
      try {
        const cidBytes = await contract.getModelCidBytes(i);
        if (Array.isArray(cidBytes)) {
          partialCID = new TextDecoder().decode(Uint8Array.from(cidBytes.map(b => Number(b)))).replace(/\0/g, "");
        } else {
          partialCID = toUtf8String(cidBytes).replace(/\0/g, "");
        }
      } catch (err) {
        console.warn(`Skipping model ${i}, failed to fetch CID:`, err);
        continue;
      }

      blockchainCIDs.push(partialCID);
    }


    

    const models = await Model.find({
      $or: blockchainCIDs.map(cid => ({ cid: { $regex: `^${cid}` } })),
    })
      .select("modelName description inputFormat cid")
      .lean();

    return res.json({ success: true, models });
  } catch (err) {
    console.error("Error fetching visible models:", err);
    return res.status(500).json({ success: false, error: "Server error" });
  }
});

export default router;
