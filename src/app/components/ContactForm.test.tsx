/** The contact form: what it sends, and what the visitor sees afterwards. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ContactForm } from "./ContactForm";
import { solveBotCheck } from "../services/botCheck";

// The real solver needs Web Workers, which the test browser doesn't have.
vi.mock("../services/botCheck", () => ({ solveBotCheck: vi.fn(async () => "SOLUTION") }));

const fetchMock = vi.fn();

/** Fill in both fields and press Send. */
function send(message = "Hello there") {
	fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "teacher@example.com" } });
	fireEvent.change(screen.getByLabelText("Message"), { target: { value: message } });
	fireEvent.click(screen.getByRole("button", { name: "Send message" }));
}

beforeEach(() => {
	localStorage.clear();
	fetchMock.mockReset();
	vi.stubGlobal("fetch", fetchMock);
	vi.stubEnv("VITE_API_URL", "https://test-api.example.com/common-era");
	vi.stubEnv("VITE_CONTACT_API_KEY", "test-key");
});
afterEach(() => {
	vi.unstubAllGlobals();
	// Not unstubAllEnvs: that would also undo src/test/setup.ts's API URL.
	vi.stubEnv("VITE_API_URL", "https://test-api.example.com");
});

describe("ContactForm", () => {
	it("sends to the API server's root, then thanks the visitor", async () => {
		fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
		render(<ContactForm />);
		send();

		expect(await screen.findByRole("status")).toHaveTextContent("teacher@example.com");
		const [url, init] = fetchMock.mock.calls[0];
		expect(String(url)).toBe("https://test-api.example.com/contact/common-era");
		expect(init.headers["X-Contact-API-Key"]).toBe("test-key");
		expect(JSON.parse(init.body)).toEqual({ email: "teacher@example.com", message: "Hello there", altcha: "SOLUTION" });
		expect(solveBotCheck).toHaveBeenCalledWith("contact:common-era");
	});

	it("still sends when the bot check can't be solved", async () => {
		vi.mocked(solveBotCheck).mockResolvedValueOnce(undefined);
		fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
		render(<ContactForm />);
		send();

		await screen.findByRole("status");
		expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ email: "teacher@example.com", message: "Hello there" });
	});

	it("passes on the hidden field when a program fills it in", async () => {
		fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
		const { container } = render(<ContactForm />);
		const field = container.querySelector<HTMLInputElement>("[name=hp_topic]")!;
		// Out of reach for people: no Tab key, no screen reader.
		expect(field).toHaveAttribute("tabindex", "-1");
		expect(field.closest("[aria-hidden=true]")).not.toBeNull();
		field.value = "buy now";
		send();

		await screen.findByRole("status");
		expect(JSON.parse(fetchMock.mock.calls[0][1].body).hp_topic).toBe("buy now");
	});

	it("shows the API's own words when the bot check is refused", async () => {
		fetchMock.mockResolvedValue(Response.json({ code: "BOT_CHECK_FAILED", message: "Please try once more." }, { status: 403 }));
		render(<ContactForm />);
		send();
		expect(await screen.findByRole("alert")).toHaveTextContent("Please try once more.");
	});

	it("explains the limit and keeps the message", async () => {
		fetchMock.mockResolvedValue(new Response("Too many contact attempts", { status: 429 }));
		render(<ContactForm />);
		send();

		expect(await screen.findByRole("alert")).toHaveTextContent("try again in a few days");
		expect(screen.getByLabelText("Message")).toHaveValue("Hello there");
	});

	it("doesn't spend a try on a blank message", () => {
		render(<ContactForm />);
		send("   ");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("points to Discord when there's no key", () => {
		vi.stubEnv("VITE_CONTACT_API_KEY", "");
		render(<ContactForm />);
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
		expect(screen.getByText(/reach us on Discord/)).toBeInTheDocument();
	});
});
