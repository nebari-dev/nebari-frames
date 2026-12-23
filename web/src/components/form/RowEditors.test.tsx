import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm, useFormContext, useWatch, FormProvider } from "react-hook-form";
import { expect, it } from "vitest";
import type { ReactNode } from "react";
import { TerminologyEditor } from "./TerminologyEditor";
import { ListEditor } from "./ListEditor";

function Wrap({ children }: { children: ReactNode }) {
  const methods = useForm({ defaultValues: { slots: { terminology: [], rules: [] } } });
  return <FormProvider {...methods}>{children}</FormProvider>;
}

function Values() {
  const { control } = useFormContext();
  const rules = useWatch({ control, name: "slots.rules" }) as string[];
  return <output>{JSON.stringify(rules)}</output>;
}

it("TerminologyEditor adds and removes rows", async () => {
  render(<Wrap><TerminologyEditor /></Wrap>);
  await userEvent.click(screen.getByRole("button", { name: /add term/i }));
  expect(screen.getByPlaceholderText("Term")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /remove/i }));
  expect(screen.queryByPlaceholderText("Term")).not.toBeInTheDocument();
});

it("ListEditor stores one entry per bullet", async () => {
  render(<Wrap><ListEditor name="slots.rules" label="Rules" /><Values /></Wrap>);
  // jsdom cannot type into the rich text view, so write through the source.
  await userEvent.click(screen.getByRole("tab", { name: "Markdown" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Rules Markdown" }), "- one{enter}- two{enter}  wrapped");
  expect(screen.getByRole("status")).toHaveTextContent(JSON.stringify(["one", "two\nwrapped"]));
  // What the author typed is left as typed, not rewritten from the parsed list.
  expect(screen.getByRole("textbox", { name: "Rules Markdown" })).toHaveValue("- one\n- two\n  wrapped");
});
