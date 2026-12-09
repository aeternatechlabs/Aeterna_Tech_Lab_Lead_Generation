import { describe, expect, it } from "vitest";
import {
  findIndiaStateConfig,
  INDIA_STATE_CONFIGS,
} from "../src/constants/sources.constants";

describe("India 28 States + 8 UTs data.gov.in configuration", () => {
  it("contains all 28 states and 8 UTs with unique codes and non-empty API filter values", () => {
    const states = INDIA_STATE_CONFIGS.filter((s) => s.type === "state");
    const uts = INDIA_STATE_CONFIGS.filter((s) => s.type === "ut");
    expect(states).toHaveLength(28);
    expect(uts.length).toBeGreaterThanOrEqual(8);

    const codes = INDIA_STATE_CONFIGS.map((s) => s.code);
    expect(new Set(codes).size).toBe(INDIA_STATE_CONFIGS.length);
    expect(INDIA_STATE_CONFIGS.every((s) => s.apiFilterValue.trim().length > 0)).toBe(true);
  });

  it("maps legacy RoC CompanyStateCode values accurately", () => {
    expect(findIndiaStateConfig("OD")?.apiFilterValue).toBe("orissa");
    expect(findIndiaStateConfig("CG")?.apiFilterValue).toBe("chattisgarh");
    expect(findIndiaStateConfig("DN")?.apiFilterValue).toBe("dadra & nagar haveli");
    expect(findIndiaStateConfig("AN")?.apiFilterValue).toBe("andaman and nicobar islands");
    expect(findIndiaStateConfig("maharashtra")?.code).toBe("MH");
  });
});
