
from pathlib import Path
from contextlib import asynccontextmanager
from typing import Literal

import joblib
import pandas as pd

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from pydantic import BaseModel, Field, ConfigDict, model_validator


# ---------- Project paths ----------

BASE_DIR = Path(__file__).resolve().parent

MODEL_PATH = BASE_DIR / "credit_risk_model.pkl"
THRESHOLD_PATH = BASE_DIR / "best_threshold.pkl"
STATIC_DIR = BASE_DIR / "static"


# ---------- Model storage ----------

ml_model = {}


# ---------- Application lifespan ----------

@asynccontextmanager
async def lifespan(app: FastAPI):

    # Load trained calibrated model
    ml_model["model"] = joblib.load(MODEL_PATH)

    # Load optimized classification threshold
    ml_model["threshold"] = float(
        joblib.load(THRESHOLD_PATH)
    )

    yield

    # Clear resources when application shuts down
    ml_model.clear()


app = FastAPI(
    title="Credit Risk Assessment API",
    description="Predict loan default probability using calibrated XGBoost.",
    version="1.0.0",
    lifespan=lifespan
)


# ---------- Input validation ----------

class LoanApplication(BaseModel):

    model_config = ConfigDict(extra="forbid")

    person_age: int = Field(ge=18, le=100)

    person_income: float = Field(gt=0)

    person_home_ownership: Literal[
        "RENT",
        "MORTGAGE",
        "OWN",
        "OTHER"
    ]

    person_emp_length: float = Field(ge=0, le=60)

    loan_intent: Literal[
        "PERSONAL",
        "EDUCATION",
        "MEDICAL",
        "VENTURE",
        "HOMEIMPROVEMENT",
        "DEBTCONSOLIDATION"
    ]

    loan_grade: Literal[
        "A", "B", "C", "D", "E", "F", "G"
    ]

    loan_amnt: float = Field(gt=0)

    loan_int_rate: float = Field(gt=0, le=40)

    loan_percent_income: float = Field(gt=0)

    cb_person_default_on_file: Literal["Y", "N"]

    cb_person_cred_hist_length: int = Field(ge=0, le=60)

    @model_validator(mode="after")
    def validate_employment_length(self):

        if self.person_emp_length > self.person_age:
            raise ValueError(
                "Employment length cannot exceed applicant age."
            )

        return self


# ---------- Prediction endpoint ----------

@app.post("/predict")
def predict(data: LoanApplication):

    # Convert validated Pydantic object into DataFrame
    input_df = pd.DataFrame([data.model_dump()])

    # Get probability of class 1 (Default)
    probability = float(
        ml_model["model"].predict_proba(input_df)[0, 1]
    )

    # Retrieve optimized threshold
    threshold = ml_model["threshold"]

    # Classify based on optimized threshold
    prediction = int(probability >= threshold)

    return {
        "default_probability": probability,
        "default_prediction": prediction,
        "threshold": threshold,
        "Result": "High Risk" if prediction == 1 else "Low Risk"
    }


# ---------- Serve frontend ----------

app.mount(
    "/",
    StaticFiles(
        directory=str(STATIC_DIR),
        html=True
    ),
    name="static"
)
