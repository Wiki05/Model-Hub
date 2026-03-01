import express from "express";
import crypto from "crypto";
import { connectDB } from '../lib/db.js';
import { Model } from '../models/Model.js';
import { ethers } from 'ethers';


import contractABI from '../abi/ModelMarketplace.json' with { type: "json" };

const router = express.Router();

const contractAddress = process.env.CONTRACT_ADDRESS;
const privateKey = process.env.BACKEND_PRIVATE_KEY;
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
const wallet = new ethers.Wallet(privateKey, provider);
const contract = new ethers.Contract(contractAddress, contractABI, wallet);

router.post("/generate-api-key", async (req, res) => {
  try {
    await connectDB();

    let { modelId, userAddress } = req.body;
    console.log("👉 Received Body:", req.body);

  
    modelId = Number(modelId);
    if (isNaN(modelId) || !userAddress) {
      return res.status(400).json({ error: "Missing or invalid modelId or userAddress" });
    }


    const alreadyGenerated = await contract.hasApiKey(modelId, userAddress);
    if (alreadyGenerated) {
      return res.status(400).json({ error: "API key already generated for this model and user" });
    }


    const credits = await contract.getCredits(userAddress, modelId);
    const numericCredits = Number(credits);
    if (numericCredits <= 0) {
      return res.status(403).json({ error: "No credits available to generate API key" });
    }

   
    const secret = process.env.API_SECRET_KEY;
    const payload = `${modelId}-${userAddress}-${Date.now()}`;
    const hmac = crypto.createHmac("sha256", secret).update(payload).digest("hex");

    
    const cid = await contract.getModelCid(modelId);

  
    await Model.updateOne(
      { cid },
      {
        $push: {
          apiKeys: {
            user: userAddress,
            key: hmac,
            createdAt: new Date(),
          },
          localCredits: {
            user: userAddress,
            remaining: numericCredits,
            fetchAtSc: numericCredits,
            lastSyncedAt: new Date(),
          },
          apiUsageLogs: {
            user: userAddress,
            usedAt: new Date(),
            creditsBefore: numericCredits,
            creditsUsed: 0,
            notes: "API key generated - initial credit sync",
          },
        },
      },
      { upsert: true }
    );


    const tx = await contract.setApiKeyGenerated(modelId, userAddress);
    await tx.wait();

    return res.json({ success: true, apiKey: hmac });
  } catch (err) {
    console.error(" API key generation failed:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});


router.get("/api-key-info", async (req, res) => {
  try {
    await connectDB();

    let { modelId, userAddress } = req.query;

    modelId = Number(modelId);
    if (isNaN(modelId) || !userAddress) {
      return res.status(400).json({ error: "Missing or invalid modelId or userAddress" });
    }


    const cid = await contract.getModelCid(modelId);

    const model = await Model.findOne({ cid }).lean();
    if (!model) {
      return res.status(404).json({ error: "Model not found in database" });
    }

 
    const apiKeyData =
      model.apiKeys?.find((k) => k.user.toLowerCase() === userAddress.toLowerCase()) || null;
    const creditData =
      model.localCredits?.find((c) => c.user.toLowerCase() === userAddress.toLowerCase()) || null;
    const usageLogs =
      model.apiUsageLogs?.filter((log) => log.user.toLowerCase() === userAddress.toLowerCase()) ||
      [];


    const [uploader, creditPrice, uploadTime, purchaseCount] = await contract.getModelStats(modelId);

    const essentialInfo = {
      modelName: model.modelName,
      price: Number(creditPrice),
      uploader,
      uploadTime: Number(uploadTime),
      purchaseCount: Number(purchaseCount),
      cid: model.cid,
      inputFormat: model.inputFormat,
    };

    const response = {
      success: true,
      modelInfo: essentialInfo,
      apiKey: apiKeyData,
      localCredits: creditData,
      usageLogs,
    };

    console.log(" API Key Info:", response);
    return res.json(response);
  } catch (err) {
    console.error(" Failed to fetch API key info:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
