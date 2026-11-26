"""Tests for gate matrices and per-operation validation."""

from __future__ import annotations

import numpy as np
import pytest

from simulation.errors import GateValidationError
from simulation.gates import (
    GATE_ORDER,
    build_gate_matrix,
    get_gate,
    list_gate_specs,
    validate_operation,
)

REQUIRED_GATES = [
    "I",
    "X",
    "Y",
    "Z",
    "H",
    "S",
    "T",
    "RX",
    "RY",
    "RZ",
    "CNOT",
    "CZ",
    "SWAP",
]


def test_registry_exposes_every_required_gate_in_order():
    assert list(GATE_ORDER) == REQUIRED_GATES
    assert [spec.name for spec in list_gate_specs()] == REQUIRED_GATES


@pytest.mark.parametrize("spec", list_gate_specs(), ids=lambda spec: spec.name)
def test_every_gate_is_unitary(spec):
    matrix = spec.matrix(tuple(0.42 for _ in spec.param_names))
    assert np.allclose(
        matrix.conj().T @ matrix, np.eye(matrix.shape[0]), atol=1e-12
    )


def test_hadamard_matrix_matches_definition():
    expected = np.array([[1.0, 1.0], [1.0, -1.0]]) / np.sqrt(2.0)
    assert np.allclose(build_gate_matrix("H"), expected)


def test_pauli_x_is_self_inverse():
    x_gate = build_gate_matrix("X")
    assert np.allclose(x_gate @ x_gate, np.eye(2))


def test_rx_pi_equals_minus_i_times_x():
    assert np.allclose(
        build_gate_matrix("RX", [np.pi]),
        -1.0j * build_gate_matrix("X"),
        atol=1e-12,
    )


def test_rz_pi_equals_minus_i_times_z():
    assert np.allclose(
        build_gate_matrix("RZ", [np.pi]),
        -1.0j * build_gate_matrix("Z"),
        atol=1e-12,
    )


def test_gate_names_are_trimmed_and_case_insensitive():
    assert get_gate(" cnot ").name == "CNOT"
    assert get_gate("h").name == "H"


def test_unknown_gate_is_rejected():
    with pytest.raises(GateValidationError, match="Unsupported gate 'TOFFOLI'"):
        get_gate("TOFFOLI")


def test_blank_gate_name_is_rejected():
    with pytest.raises(GateValidationError, match="must not be empty"):
        get_gate("   ")


def test_rotation_requires_exactly_one_parameter():
    with pytest.raises(GateValidationError, match="expects 1 parameter"):
        build_gate_matrix("RX")
    with pytest.raises(GateValidationError, match="expects 1 parameter"):
        build_gate_matrix("RX", [0.1, 0.2])


def test_fixed_gate_rejects_parameters():
    with pytest.raises(GateValidationError, match="expects 0 parameter"):
        build_gate_matrix("X", [0.1])


@pytest.mark.parametrize("bad_value", [float("nan"), float("inf"), -float("inf")])
def test_non_finite_rotation_parameter_is_rejected(bad_value):
    with pytest.raises(GateValidationError, match="non-finite"):
        build_gate_matrix("RZ", [bad_value])


@pytest.mark.parametrize(
    ("gate", "qubits", "params", "message"),
    [
        ("CNOT", (0,), (), "acts on 2 qubit"),
        ("X", (0, 1), (), "acts on 1 qubit"),
        ("X", (3,), (), "out of range"),
        ("X", (-1,), (), "out of range"),
        ("CNOT", (1, 1), (), "distinct control and target"),
        ("CZ", (2, 2), (), "distinct control and target"),
        ("SWAP", (0, 0), (), "same qubit"),
        ("RX", (0,), (), "expects 1 parameter"),
        ("RX", (0,), (0.1, 0.2), "expects 1 parameter"),
        ("X", (0,), (0.5,), "expects 0 parameter"),
    ],
)
def test_validate_operation_rejects_bad_operations(gate, qubits, params, message):
    with pytest.raises(GateValidationError, match=message):
        validate_operation(gate, qubits, params, num_qubits=3)


def test_validate_operation_rejects_non_integer_qubits():
    with pytest.raises(GateValidationError, match="must be integers"):
        validate_operation("X", (0.5,), (), num_qubits=2)  # type: ignore[arg-type]
    with pytest.raises(GateValidationError, match="must be integers"):
        validate_operation("X", (True,), (), num_qubits=2)


def test_validate_operation_returns_normalised_values():
    spec, qubits, params = validate_operation(
        "rx", (1,), (0.5,), num_qubits=2
    )
    assert spec.name == "RX"
    assert qubits == (1,)
    assert params == (0.5,)
