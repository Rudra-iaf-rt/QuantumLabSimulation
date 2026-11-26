"""FastAPI application entry point for the Quantum Lab Simulator backend.

Run from the ``backend`` directory::

    uvicorn main:app --reload --port 8000

Interactive API documentation is then available at
``http://127.0.0.1:8000/docs``.
"""

from __future__ import annotations

import logging
import os
import platform

import numpy as np
from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from models.schemas import HealthResponse, RootResponse
from routers.circuit import router as circuit_router
from simulation.engine import MAX_OPERATIONS, MAX_QUBITS, MAX_SHOTS
from simulation.errors import SimulationError

SERVICE_NAME = "Quantum Lab Simulator API"
API_VERSION = "1.0.0"
DESCRIPTION = (
    "Modular state-vector quantum circuit simulator. Implements I, X, Y, Z, "
    "H, S, T, RX, RY, RZ, CNOT, CZ and SWAP on up to "
    f"{MAX_QUBITS} qubits, with exact complex amplitudes, computational-basis "
    "measurement, optional stochastic noise and gate-by-gate stepping."
)

DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173,http://127.0.0.1:5173,"
    "http://localhost:3000,http://127.0.0.1:3000,"
    "http://localhost:4173,http://127.0.0.1:4173"
)

logger = logging.getLogger("quantum_lab")


def _cors_origins() -> list[str]:
    """Read allowed frontend origins from ``CORS_ORIGINS`` (comma separated)."""
    raw = os.getenv("CORS_ORIGINS", DEFAULT_CORS_ORIGINS)
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    return origins or list(DEFAULT_CORS_ORIGINS.split(","))


app = FastAPI(
    title=SERVICE_NAME,
    version=API_VERSION,
    description=DESCRIPTION,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Process-Time-Ms"],
)

app.include_router(circuit_router, prefix="/api")


# ---------------------------------------------------------------------------
# Error handling
# ---------------------------------------------------------------------------


@app.exception_handler(SimulationError)
async def handle_simulation_error(
    request: Request, exc: SimulationError
) -> JSONResponse:
    """Map domain validation errors to HTTP 422 with a readable message."""
    logger.info(
        "Rejected %s %s: %s", request.method, request.url.path, exc
    )
    return JSONResponse(
        status_code=422,
        content={"detail": str(exc), "error_type": type(exc).__name__},
    )


@app.exception_handler(RequestValidationError)
async def handle_request_validation_error(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Flatten Pydantic validation errors into a single readable message."""
    errors = jsonable_encoder(exc.errors())
    messages = "; ".join(
        f"{'.'.join(str(part) for part in error.get('loc', ()))}: "
        f"{error.get('msg', 'invalid value')}"
        for error in errors
    )
    logger.info(
        "Invalid request body for %s %s: %s",
        request.method,
        request.url.path,
        messages,
    )
    return JSONResponse(
        status_code=422,
        content={
            "detail": messages or "Invalid request payload",
            "error_type": "RequestValidationError",
            "errors": errors,
        },
    )


@app.exception_handler(Exception)
async def handle_unexpected_error(
    request: Request, exc: Exception
) -> JSONResponse:
    """Return a JSON 500 instead of leaking a traceback to the client."""
    logger.exception(
        "Unhandled error while processing %s %s",
        request.method,
        request.url.path,
    )
    return JSONResponse(
        status_code=500,
        content={
            "detail": "Internal server error. Check the server logs.",
            "error_type": type(exc).__name__,
        },
    )


# ---------------------------------------------------------------------------
# Service endpoints
# ---------------------------------------------------------------------------


@app.get(
    "/",
    response_model=RootResponse,
    tags=["Service"],
    summary="Service discovery",
)
def read_root() -> RootResponse:
    """Return service metadata and the list of available endpoints."""
    return RootResponse(
        name=SERVICE_NAME,
        version=API_VERSION,
        description=DESCRIPTION,
        docs_url="/docs",
        openapi_url="/openapi.json",
        endpoints=[
            "GET /",
            "GET /api/health",
            "GET /api/gates",
            "POST /api/circuit/execute",
            "POST /api/circuit/measure",
            "POST /api/circuit/step",
        ],
    )


@app.get(
    "/api/health",
    response_model=HealthResponse,
    tags=["Service"],
    summary="Health check",
)
def health() -> HealthResponse:
    """Report liveness, versions and simulator limits."""
    return HealthResponse(
        status="ok",
        service=SERVICE_NAME,
        version=API_VERSION,
        python_version=platform.python_version(),
        numpy_version=np.__version__,
        max_qubits=MAX_QUBITS,
        max_operations=MAX_OPERATIONS,
        max_shots=MAX_SHOTS,
    )


if __name__ == "__main__":  # pragma: no cover - manual launch helper
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
