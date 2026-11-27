/**
 * Named aliases over the generated OpenAPI schema.
 *
 * `openapi.ts` is produced from the live FastAPI document with
 * `npm run generate:types`. Never hand-edit that file; add aliases here.
 */
import type { components } from "./openapi";

export type Schemas = components["schemas"];

export type BasisStateProbability = Schemas["BasisStateProbability"];
export type CircuitDefinition = Schemas["CircuitDefinition"];
export type ErrorResponse = Schemas["ErrorResponse"];
export type ExecuteRequest = Schemas["ExecuteRequest"];
export type ExecuteResponse = Schemas["ExecuteResponse"];
export type GateInfo = Schemas["GateInfo"];
export type GateOperation = Schemas["GateOperation"];
export type GatesResponse = Schemas["GatesResponse"];
export type HealthResponse = Schemas["HealthResponse"];
export type IntermediateState = Schemas["IntermediateState"];
export type MeasureRequest = Schemas["MeasureRequest"];
export type MeasureResponse = Schemas["MeasureResponse"];
export type NoiseConfig = Schemas["NoiseConfig"];
export type RootResponse = Schemas["RootResponse"];
export type StateInfo = Schemas["StateInfo"];
export type StepRequest = Schemas["StepRequest"];
export type StepResponse = Schemas["StepResponse"];

export type NoiseModel = NoiseConfig["model"];
export type NoiseApplyTo = NoiseConfig["apply_to"];

export type { components, paths, operations } from "./openapi";
