"""Exception hierarchy for the Quantum Lab Simulator.

Every error that is caused by an invalid *request* (bad gate name, qubit
index, shot count, non-normalizable state, ...) derives from
:class:`SimulationError`.  The FastAPI layer registers a single handler for
this base class and turns it into an HTTP ``422 Unprocessable Entity``
response, so domain code never needs to know about HTTP.
"""

from __future__ import annotations

__all__ = [
    "SimulationError",
    "GateValidationError",
    "CircuitValidationError",
    "MeasurementError",
]


class SimulationError(Exception):
    """Base class for all recoverable, user-facing simulator errors."""


class GateValidationError(SimulationError):
    """Raised when a gate name, arity, qubit index or parameter is invalid."""


class CircuitValidationError(SimulationError):
    """Raised when a circuit as a whole is malformed or too large."""


class MeasurementError(SimulationError):
    """Raised when a measurement request is invalid."""
