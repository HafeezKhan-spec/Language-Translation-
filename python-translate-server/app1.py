from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import logging
import os
from transformers import AutoTokenizer, AutoModelForSeq2SeqLM
import torch

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

os.environ["PROTOCOL_BUFFERS_PYTHON_IMPLEMENTATION"] = "python"

model_name = "HafeezKing/my_model_en-te"
tokenizer = AutoTokenizer.from_pretrained(model_name)
model = AutoModelForSeq2SeqLM.from_pretrained(model_name)

app = FastAPI(title="English to Telugu Translation API (HF)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def translate_to_telugu(text: str) -> str:
    try:
        logger.info(f"Translating text with model {model_name}")
        inputs = tokenizer(text, return_tensors="pt", padding=True, truncation=True)
        with torch.no_grad():
            outputs = model.generate(**inputs, max_length=256)
        translation = tokenizer.batch_decode(outputs, skip_special_tokens=True)[0]
        return translation.strip()
    except Exception as e:
        logger.error(f"Translation error: {str(e)}")
        raise


@app.post("/translate")
async def translate(request: Request):
    try:
        body = await request.json()
        text = body.get("text")

        if not text:
            raise HTTPException(status_code=400, detail="Text cannot be empty")

        translated_text = translate_to_telugu(text)
        return {"translatedText": translated_text}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Endpoint error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Translation error: {str(e)}")


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


if __name__ == "__main__":
    logger.info("Starting server with Hugging Face model...")
    uvicorn.run("app1:app", host="0.0.0.0", port=8000, reload=True)

