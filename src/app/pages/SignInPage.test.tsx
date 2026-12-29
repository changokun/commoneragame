/**
 * Tests for the sign-in page's three steps. The account service is mocked
 * (vi.mock), so these check only what the page does with its answers.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("../services/account", async (importOriginal) => {
	const real = await importOriginal<typeof import("../services/account")>();
	return { ...real, requestCode: vi.fn(), verifyCode: vi.fn(), completeSignup: vi.fn() };
});
import { requestCode, verifyCode, completeSignup, AccountError } from "../services/account";
import { SignInPage } from "./SignInPage";

/** The page at /sign-in, with a stand-in page to land on afterwards. */
function renderPage(url = "/sign-in") {
	render(
		<MemoryRouter initialEntries={[url]}>
			<Routes>
				<Route path="/sign-in" element={<SignInPage />} />
				<Route path="*" element={<p>Landed on another page</p>} />
			</Routes>
		</MemoryRouter>,
	);
}

/** Put text in a field (fireEvent.change, as typing would end up). */
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

/** Type an email, ask for the code, and wait for the code step. */
async function getToCodeStep() {
	type("Email", "ada@example.com");
	click("Email me a code");
	await screen.findByLabelText("Code");
}

describe("SignInPage", () => {
	beforeEach(() => vi.clearAllMocks());

	it("signs an existing player in and goes to the next page", async () => {
		vi.mocked(requestCode).mockResolvedValue({});
		vi.mocked(verifyCode).mockResolvedValue({ kind: "signedIn", account: {} as never });
		renderPage("/sign-in?next=/new-game");

		await getToCodeStep();
		expect(screen.getByText(/We sent a code to/)).toBeInTheDocument();
		// The code field takes focus when the step appears.
		expect(screen.getByLabelText("Code")).toHaveFocus();

		type("Code", "abcd-2345");
		click("Continue");
		expect(verifyCode).toHaveBeenCalledWith("ada@example.com", "abcd-2345");
		expect(await screen.findByText("Landed on another page")).toBeInTheDocument();
	});

	it("asks a new player for a username, then creates the account", async () => {
		vi.mocked(requestCode).mockResolvedValue({ devCode: "ABCD-2345" });
		vi.mocked(verifyCode).mockResolvedValue({ kind: "needsUsername", signupToken: "S" });
		vi.mocked(completeSignup).mockResolvedValue({} as never);
		renderPage();

		await getToCodeStep();
		// The API's local test mode shows the code on the page.
		expect(screen.getByText("ABCD-2345")).toBeInTheDocument();
		type("Code", "ABCD-2345");
		click("Continue");

		await screen.findByLabelText("Username");
		type("Username", "Ada");
		click("Create account");
		expect(completeSignup).toHaveBeenCalledWith("S", "Ada");
		expect(await screen.findByText("Landed on another page")).toBeInTheDocument();
	});

	it("shows the API's message when the code is wrong", async () => {
		vi.mocked(requestCode).mockResolvedValue({});
		vi.mocked(verifyCode).mockRejectedValue(new AccountError("That code isn’t right.", 400, 4));
		renderPage();

		await getToCodeStep();
		type("Code", "WRONG");
		click("Continue");
		expect(await screen.findByRole("alert")).toHaveTextContent("That code isn’t right.");
	});

	it("passes on the hidden field, which only programs fill in", async () => {
		vi.mocked(requestCode).mockResolvedValue({});
		renderPage();
		const field = document.querySelector<HTMLInputElement>('input[name="hp_topic"]')!;
		// Changed without telling React, as some programs do.
		field.value = "spam";
		await getToCodeStep();
		expect(requestCode).toHaveBeenCalledWith("ada@example.com", "spam");
	});

	it("sends nothing for the hidden field when a person signs in", async () => {
		vi.mocked(requestCode).mockResolvedValue({});
		renderPage();
		await getToCodeStep();
		expect(requestCode).toHaveBeenCalledWith("ada@example.com", "");
	});

	it("doesn’t promise a code when the API is too busy for new players", async () => {
		vi.mocked(requestCode).mockResolvedValue({ busy: true });
		renderPage();
		await getToCodeStep();
		expect(screen.getByText(/unusually many requests/)).toBeInTheDocument();
		expect(screen.queryByText(/We sent a code to/)).not.toBeInTheDocument();
	});

	it("never follows a next= link to another site", async () => {
		vi.mocked(requestCode).mockResolvedValue({});
		vi.mocked(verifyCode).mockResolvedValue({ kind: "signedIn", account: {} as never });
		renderPage("/sign-in?next=https://evil.example");
		await getToCodeStep();
		type("Code", "ABCD-2345");
		click("Continue");
		// It goes to /account instead, which the catch-all route stands in for.
		expect(await screen.findByText("Landed on another page")).toBeInTheDocument();
	});
});
