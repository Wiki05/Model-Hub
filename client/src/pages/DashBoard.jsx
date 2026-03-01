import React, { useEffect, useState } from 'react';
import { useWallet } from '../context/WalletProvider';
import { Wallet, MoveDiagonal } from 'lucide-react';

const Dashboard = () => {
  const { account, contract, connectWallet } = useWallet();
  const [earnings, setEarnings] = useState(0);
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (contract && account) {
      loadDashboard();
    }
  }, [contract, account]);

  const loadDashboard = async () => {
    try {
      setLoading(true);

     
      const totalEarnings = await contract.getUploaderEarnings(account);
      setEarnings(Number(totalEarnings));

  
      const modelCounter = await contract.getModelCounter();
     const ownedModels = [];
for (let i = 0; i < Number(modelCounter); i++) {
  try {
    const stats = await contract.getModelStats(i);
    console.log('Model stats for ID', i, stats);
    const owner = stats[0];
    if (owner?.toLowerCase() === account.toLowerCase()) {
      const ipfsCID = await contract.getModelCid(i);
      console.log('IPFS CID for model ID', i, ipfsCID);
      ownedModels.push({
        id: i,
        ipfsCID,
        creditPrice: Number(stats[1]),
        creditsSold: Number(stats[2]),
        earnings: Number(stats[3] || 0),
      });
    }
  } catch (err) {
  
    console.warn(`Skipping model ID ${i}:`, err.message);
    continue;
  }
}


      setModels(ownedModels);
    } catch (err) {
      console.error('Failed to load dashboard', err);
    } finally {
      setLoading(false);
    }
  };

  if (!account) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6 text-white"
        style={{
          backgroundColor: "#0e0e0e",
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      >
        <div className="bg-gradient-to-br from-white/5 to-white/10 border border-white/10 backdrop-blur-lg rounded-2xl p-8 max-w-sm w-full text-center">
          <h2 className="text-2xl font-bold mb-4">Wallet Required</h2>
          <button
            onClick={connectWallet}
            className="w-full bg-gradient-to-r from-red-500 to-pink-500 px-4 py-2 rounded-lg font-medium hover:scale-105 transition"
          >
            Connect Wallet
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto text-white">
      <h1 className="text-3xl font-semibold mt-20 mb-6">Model Owner Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-gradient-to-br from-green-500/10 to-green-500/5 border border-green-500/20 flex items-center space-x-4 shadow-lg rounded-2xl p-5 hover:shadow-green-500/30 transition">
          <Wallet className="text-3xl text-green-400" />
          <div>
            <h2 className="text-lg font-medium">Total Earnings</h2>
            <p className="text-2xl mt-2 font-bold">{(earnings / 1e18).toFixed(4)} ETH</p>
          </div>
        </div>

        <div className="bg-gradient-to-br from-blue-500/10 to-blue-500/5 border border-blue-500/20 flex items-center space-x-4 shadow-lg rounded-2xl p-5 hover:shadow-blue-500/30 transition">
          <MoveDiagonal className="text-3xl text-blue-400" />
          <div>
            <h2 className="text-lg font-medium">Your Models</h2>
            <p className="text-2xl mt-2 font-bold">{models.length}</p>
          </div>
        </div>
      </div>

      <div className="mb-10">
        <h2 className="text-2xl font-semibold mb-4">Your Uploaded Models</h2>
        <div className="overflow-auto rounded-2xl border border-gray-700 bg-black/50 backdrop-blur-sm">
          <table className="min-w-full text-left">
            <thead className="bg-gradient-to-r from-gray-900/30 to-black/30 border-b border-gray-700">
              <tr>
                <th className="px-6 py-4 text-sm font-semibold text-red-100 tracking-wide">Model ID</th>
                <th className="px-6 py-4 text-sm font-semibold text-red-100 tracking-wide">IPFS CID</th>
                <th className="px-6 py-4 text-sm font-semibold text-red-100 tracking-wide">Price</th>
                <th className="px-6 py-4 text-sm font-semibold text-red-100 tracking-wide">Credits Sold</th>
                <th className="px-6 py-4 text-sm font-semibold text-red-100 tracking-wide">Earnings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {models.map((model, idx) => (
                <tr key={idx} className="group hover:bg-gradient-to-r hover:from-red-900/10 hover:to-transparent transition-all duration-300 hover:shadow-lg hover:shadow-red-500/5">
                  <td className="px-6 py-4 text-gray-200 font-medium">
                    <span className="bg-red-500/10 px-3 py-1 rounded-full text-sm border border-red-500/20">
                      {model.id}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="max-w-xs truncate text-gray-300 font-mono text-sm bg-black/30 px-3 py-1 rounded-lg border border-red-500/10" title={model.ipfsCID}>
                      {model.ipfsCID}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-200 font-medium">
                    <span className="text-red-400">{(model.creditPrice / 1e18).toFixed(4)}</span>
                  </td>
                  <td className="px-6 py-4 text-gray-200 font-medium">
                    <span className="bg-gray-800/50 px-3 py-1 rounded-full text-sm border border-gray-600/30">
                      {model.creditsSold}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
                      <span className="text-green-400 font-bold text-lg bg-green-500/10 px-3 py-1 rounded-lg border border-green-500/20">
                        {(model.earnings / 1e18).toFixed(4)} ETH
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
              {!models.length && !loading && (
                <tr>
                  <td className="px-6 py-12 text-center" colSpan="5">
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-16 h-16 rounded-full bg-black-500/10 border-2 border-red-500/20 flex items-center justify-center">
                        <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2 2v-5m16 0h-2M4 13h2m13-8a2 2 0 00-2-2H9a2 2 0 00-2 2v1h10V5z" />
                        </svg>
                      </div>
                      <div className="text-center">
                        <p className="text-gray-400 font-medium">No models found</p>
                        <p className="text-gray-500 text-sm mt-1">Upload your first model to get started</p>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
