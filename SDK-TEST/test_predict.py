from mlaas_sdk import MLaaSClient

client = MLaaSClient(
    base_url="http://localhost:3001/api",
    model_id="QmVxmw5bGG73hHZoN8Bift3Trf6n14AZE7mTvVcaRAehaK",
    user_address="0x89AA27987168868B85C32d4E7f671593641b1150",
    api_key="12bf0e9d4bd43d4cec17218c366d610e6de15f74c88d160de69c03ebe726c20a"
)


input_data = [
  {
    "text": "I hate waiting in long lines"
  },
  {
    "text": "I love stylus hackathon"
  }
]

try:
    result = client.predict(input_data)
    print(" Prediction:", result)
except Exception as e:
    print(" Error:", e)

