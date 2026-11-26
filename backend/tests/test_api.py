"""End-to-end tests for the FastAPI layer (using Starlette's TestClient)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


BELL_CIRCUIT = {
    "name": "Bell pair",
    "num_qubits": 2,
    "operations": [
        {"gate": "H", "qubits": [0], "params": []},
        {"gate": "CNOT", "qubits": [0, 1], "params": []},
    ],
}


# ---------------------------------------------------------------------------
# Service endpoints
# ---------------------------------------------------------------------------


def test_root_returns_service_metadata(client):
    response = client.get("/")
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Quantum Lab Simulator API"
    assert body["version"] == "1.0.0"
    assert "POST /api/circuit/execute" in body["endpoints"]


def test_health_endpoint(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["max_qubits"] == 12
    assert body["max_shots"] == 100_000
    assert body["python_version"].startswith("3.")


def test_gates_catalogue(client):
    response = client.get("/api/gates")
    assert response.status_code == 200
    body = response.json()
    assert body["count"] == 13
    names = [gate["name"] for gate in body["gates"]]
    assert names == [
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
    parametric = next(gate for gate in body["gates"] if gate["name"] == "RX")
    assert parametric["matrix"] is None
    assert parametric["param_names"] == ["theta"]
    hadamard = next(gate for gate in body["gates"] if gate["name"] == "H")
    assert hadamard["matrix"][0][0] == pytest.approx(
        [0.707106781187, 0.0]
    )
    cnot = next(gate for gate in body["gates"] if gate["name"] == "CNOT")
    assert len(cnot["matrix"]) == 4


# ---------------------------------------------------------------------------
# Execute
# ---------------------------------------------------------------------------


def test_execute_x_gate(client):
    payload = {
        "circuit": {
            "num_qubits": 1,
            "operations": [{"gate": "X", "qubits": [0]}],
        }
    }
    response = client.post("/api/circuit/execute", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert body["operations_applied"] == 1
    assert body["final_state"]["probabilities"] == [
        {"state": "1", "index": 1, "probability": 1.0}
    ]
    assert body["final_state"]["amplitudes"] == [[0.0, 0.0], [1.0, 0.0]]
    assert body["final_state"]["norm"] == pytest.approx(1.0)


def test_execute_bell_circuit(client):
    response = client.post(
        "/api/circuit/execute", json={"circuit": BELL_CIRCUIT}
    )
    assert response.status_code == 200
    body = response.json()
    probabilities = {
        entry["state"]: entry["probability"]
        for entry in body["final_state"]["probabilities"]
    }
    assert probabilities == pytest.approx({"00": 0.5, "11": 0.5})
    assert body["final_state"]["amplitudes"][3] == pytest.approx(
        [0.707106781187, 0.0]
    )
    assert body["intermediate_states"] == []


def test_execute_with_intermediate_states(client):
    response = client.post(
        "/api/circuit/execute",
        json={"circuit": BELL_CIRCUIT, "include_intermediate": True},
    )
    assert response.status_code == 200
    body = response.json()
    assert len(body["intermediate_states"]) == 2
    assert body["intermediate_states"][0]["gate"] == "H"
    assert body["intermediate_states"][1]["gate"] == "CNOT"
    first = {
        entry["state"]: entry["probability"]
        for entry in body["intermediate_states"][0]["state"]["probabilities"]
    }
    assert first == pytest.approx({"00": 0.5, "01": 0.5})


def test_execute_rotation_gate(client):
    payload = {
        "circuit": {
            "num_qubits": 1,
            "operations": [{"gate": "rx", "qubits": [0], "params": [3.141592653589793]}],
        }
    }
    response = client.post("/api/circuit/execute", json=payload)
    assert response.status_code == 200
    amplitudes = response.json()["final_state"]["amplitudes"]
    assert amplitudes[0] == pytest.approx([0.0, 0.0], abs=1e-9)
    assert amplitudes[1][0] == pytest.approx(0.0, abs=1e-9)
    assert amplitudes[1][1] == pytest.approx(-1.0, abs=1e-9)


def test_execute_is_reproducible_with_noise_seed(client):
    payload = {
        "circuit": {
            "num_qubits": 1,
            "operations": [{"gate": "H", "qubits": [0]}],
        },
        "noise": {"model": "depolarizing", "probability": 0.5},
        "seed": 99,
    }
    first = client.post("/api/circuit/execute", json=payload)
    second = client.post("/api/circuit/execute", json=payload)
    assert first.status_code == 200
    assert first.json()["final_state"]["amplitudes"] == second.json()[
        "final_state"
    ]["amplitudes"]
    assert first.json()["noise_applied"] is True


# ---------------------------------------------------------------------------
# Measure
# ---------------------------------------------------------------------------


def test_measure_bell_circuit(client):
    payload = {"circuit": BELL_CIRCUIT, "shots": 3000, "seed": 123}
    response = client.post("/api/circuit/measure", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert set(body["counts"]) == {"00", "11"}
    assert sum(body["counts"].values()) == 3000
    assert abs(body["counts"]["00"] - body["counts"]["11"]) < 300
    assert body["most_frequent"] in {"00", "11"}
    assert body["noise_applied"] is False


def test_measure_with_state_noise(client):
    payload = {
        "circuit": {
            "num_qubits": 1,
            "operations": [{"gate": "I", "qubits": [0]}],
        },
        "shots": 50,
        "seed": 1,
        "noise": {"model": "bit_flip", "probability": 1.0},
    }
    response = client.post("/api/circuit/measure", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert body["counts"] == {"1": 50}
    assert body["noise_applied"] is True
    assert dict(
        (entry["state"], entry["probability"]) for entry in body["probabilities"]
    ) == pytest.approx({"0": 1.0})


def test_measure_with_readout_error(client):
    payload = {
        "circuit": {"num_qubits": 1, "operations": []},
        "shots": 100,
        "seed": 5,
        "noise": {
            "model": "bit_flip",
            "probability": 0.0,
            "readout_error": 0.5,
        },
    }
    response = client.post("/api/circuit/measure", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert set(body["counts"]) == {"0", "1"}
    assert body["noise_applied"] is False
    assert body["readout_error"] == 0.5


# ---------------------------------------------------------------------------
# Step
# ---------------------------------------------------------------------------


def test_step_zero_returns_initial_state(client):
    response = client.post(
        "/api/circuit/step", json={"circuit": BELL_CIRCUIT, "step": 0}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["applied_operation"] is None
    assert body["next_operation"]["gate"] == "H"
    assert body["state"]["probabilities"] == [
        {"state": "00", "index": 0, "probability": 1.0}
    ]


def test_step_after_one_gate(client):
    response = client.post(
        "/api/circuit/step", json={"circuit": BELL_CIRCUIT, "step": 1}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["operations_applied"] == 1
    assert body["applied_operation"]["gate"] == "H"
    assert body["next_operation"]["gate"] == "CNOT"
    probabilities = {
        entry["state"]: entry["probability"]
        for entry in body["state"]["probabilities"]
    }
    assert probabilities == pytest.approx({"00": 0.5, "01": 0.5})


def test_step_out_of_range_returns_422(client):
    response = client.post(
        "/api/circuit/step", json={"circuit": BELL_CIRCUIT, "step": 3}
    )
    assert response.status_code == 422
    assert "out of range" in response.json()["detail"]


# ---------------------------------------------------------------------------
# Validation / error handling
# ---------------------------------------------------------------------------


def test_invalid_gate_name_returns_422(client):
    payload = {
        "circuit": {
            "num_qubits": 1,
            "operations": [{"gate": "FOO", "qubits": [0]}],
        }
    }
    response = client.post("/api/circuit/execute", json=payload)
    assert response.status_code == 422
    body = response.json()
    assert "Unsupported gate 'FOO'" in body["detail"]
    assert body["error_type"] == "CircuitValidationError"


def test_invalid_qubit_index_returns_422(client):
    payload = {
        "circuit": {
            "num_qubits": 2,
            "operations": [{"gate": "X", "qubits": [2]}],
        }
    }
    response = client.post("/api/circuit/execute", json=payload)
    assert response.status_code == 422
    assert "out of range" in response.json()["detail"]


def test_missing_rotation_parameter_returns_422(client):
    payload = {
        "circuit": {
            "num_qubits": 1,
            "operations": [{"gate": "RX", "qubits": [0]}],
        }
    }
    response = client.post("/api/circuit/execute", json=payload)
    assert response.status_code == 422
    assert "expects 1 parameter" in response.json()["detail"]


def test_duplicate_control_target_returns_422(client):
    payload = {
        "circuit": {
            "num_qubits": 2,
            "operations": [{"gate": "CNOT", "qubits": [1, 1]}],
        }
    }
    response = client.post("/api/circuit/execute", json=payload)
    assert response.status_code == 422
    assert "distinct control and target" in response.json()["detail"]


@pytest.mark.parametrize("shots", [0, -5, 100_001])
def test_invalid_shot_counts_return_422(client, shots):
    response = client.post(
        "/api/circuit/measure",
        json={"circuit": {"num_qubits": 1, "operations": []}, "shots": shots},
    )
    assert response.status_code == 422
    assert response.json()["error_type"] == "RequestValidationError"


def test_invalid_num_qubits_returns_422(client):
    response = client.post(
        "/api/circuit/execute",
        json={"circuit": {"num_qubits": 0, "operations": []}},
    )
    assert response.status_code == 422
    assert response.json()["error_type"] == "RequestValidationError"


def test_unknown_field_returns_422(client):
    payload = {
        "circuit": {
            "num_qubits": 1,
            "operations": [{"gate": "X", "qubits": [0], "bogus": True}],
        }
    }
    response = client.post("/api/circuit/execute", json=payload)
    assert response.status_code == 422


def test_intermediate_capture_budget_returns_422(client):
    payload = {
        "circuit": {
            "num_qubits": 12,
            "operations": [{"gate": "H", "qubits": [0]}] * 20,
        },
        "include_intermediate": True,
    }
    response = client.post("/api/circuit/execute", json=payload)
    assert response.status_code == 422
    assert "above the limit" in response.json()["detail"]


def test_unknown_route_returns_404(client):
    assert client.get("/api/does-not-exist").status_code == 404


# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------


def test_cors_preflight_allows_react_dev_origin(client):
    response = client.options(
        "/api/circuit/execute",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.status_code == 200
    assert (
        response.headers["access-control-allow-origin"]
        == "http://localhost:5173"
    )
