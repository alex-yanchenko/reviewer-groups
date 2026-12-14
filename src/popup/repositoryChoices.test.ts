import { describe, expect, it } from "vitest";
import { MOST_SHOWN, repositoryChoices, repositoryEntries, suggestionsFor } from "./repositoryChoices";

describe("repositoryEntries", () => {
  it("splits the comma-separated list once per pattern whatever the letter case, keeping the first spelling", () => {
    expect(repositoryEntries(" Acme/Billing, acme/billing,northwind/*  northwind/storefront,, ")).toEqual([
      "Acme/Billing",
      "northwind/*",
      "northwind/storefront",
    ]);
  });
});

describe("repositoryChoices", () => {
  it("lists this repository, its owner wildcard, recent repositories, then other groups' patterns, once each whatever the letter case", () => {
    expect(
      repositoryChoices({
        repository: "northwind/storefront",
        recent: ["acme/billing", "Northwind/Storefront", "acme/ledger"],
        otherGroupPatterns: ["acme/*", "ACME/Billing", "northwind/*"],
      }),
    ).toEqual(["northwind/storefront", "northwind/*", "acme/billing", "acme/ledger", "acme/*"]);
  });

  it("lists recent repositories and other groups' patterns when the popup is not on a pull request", () => {
    expect(
      repositoryChoices({ repository: null, recent: ["acme/billing"], otherGroupPatterns: ["acme/*"] }),
    ).toEqual(["acme/billing", "acme/*"]);
  });
});

describe("suggestionsFor", () => {
  const choices = ["northwind/storefront", "northwind/*", "acme/billing", "acme/ledger"];

  it("filters by a case-insensitive substring and leaves out what is already chosen", () => {
    expect(suggestionsFor(choices, ["Northwind/Storefront"], "NORTH")).toEqual(["northwind/*"]);
  });

  it("shows everything not chosen for blank text, at most 6", () => {
    const many = Array.from({ length: 9 }, (_, index) => `acme/repo-${index}`);

    expect(MOST_SHOWN).toBe(6);
    expect(suggestionsFor(many, [], " ")).toEqual(many.slice(0, 6));
  });
});
