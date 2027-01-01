/**
 * A WebSocket for tests: jsdom's would really connect. The test plays the API,
 * with receive() and drop(), and reads what the page sent.
 */
export class FakeWebSocket {
	static OPEN = 1;
	/** Every socket opened, the newest last. Clear it in beforeEach. */
	static all: FakeWebSocket[] = [];
	readyState = 0;
	sent: any[] = [];
	onopen?: () => void;
	onmessage?: (event: { data: string }) => void;
	onclose?: () => void;

	constructor(readonly url: string) { FakeWebSocket.all.push(this); }

	send(text: string) { this.sent.push(JSON.parse(text)); }
	close() { this.readyState = 3; }

	/** The connection is there. */
	open() { this.readyState = 1; this.onopen?.(); }
	/** The API sends something. */
	receive(message: unknown) { this.onmessage?.({ data: JSON.stringify(message) }); }
	/** The connection is lost. */
	drop() { this.readyState = 3; this.onclose?.(); }
}
