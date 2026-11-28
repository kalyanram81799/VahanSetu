// Runtime validation coverage for the unauthenticated sign-in experience.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ supabase: {} }));
vi.mock("../hooks/useTheme", () => ({
  useTheme: () => ({ dark: false, toggle: vi.fn() }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

import { Login } from "./Login";

describe("Login", () => {
  it("renders the sign-in form and supported role choices", () => {
    const markup = renderToStaticMarkup(
      <Login onGoSignup={() => undefined} />,
    );

    expect(markup).toContain("Vahana Setu");
    expect(markup).toContain("<form");
    expect(markup).toContain("driver");
    expect(markup).toContain("shipper");
    expect(markup).toContain("admin");
  });
});
