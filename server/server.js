import express from 'express';
import dotenv from 'dotenv';
import uploadRoute from './routes/upload.js';
import cors from "cors";
import apiRoute from './routes/apikey.js';
import decryptRoute from './routes/decrypt.js';
import predictRoute from './routes/predict.js';
import visibleModelsRoute from './routes/visibleModels.js';
import { connectDB } from './lib/db.js';

dotenv.config();
const app = express();
app.use(express.json());

app.use(cors({
  origin: "http://localhost:5173",
  credentials: true
}));



app.use('/api', uploadRoute);
app.use('/api', apiRoute);
app.use('/api', decryptRoute);
app.use('/api', predictRoute);
app.use('/api/visible-models', visibleModelsRoute);


const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  connectDB();
  console.log(` Server running on port ${PORT}`);
});
