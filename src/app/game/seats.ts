/**
 * The players of a hot-seat game while it's being set up (New Game page):
 * plain functions for the list, the checks before it's sent, and what the API
 * gets. The API repeats every check and adds its own (names it doesn't allow).
 */

import type { Account } from "../services/account";

export const MIN_SEATS = 2;
export const MAX_SEATS = 20; // the API's limit

/** One row in the list of players. */
export interface SeatDraft {
	/** Only for this page: React needs a key that stays with its row */
	id: number;
	/** The name shown on their turn. For an account, its username. */
	name: string;
	/** The account signed in on this device */
	isHost?: boolean;
	/** Another player's account, with the token that proves it's theirs */
	linked?: { accountId: string; token: string };
}

/** A problem with the list, and the row it's about (if it's about one). */
export interface SeatProblem {
	message: string;
	seatId?: number;
}

let lastId = 0;

/** A new row. Without details it's an empty name to fill in. */
export function newSeat(details: Omit<SeatDraft, "id" | "name"> & { name?: string } = {}): SeatDraft {
	lastId += 1;
	return { name: "", ...details, id: lastId };
}

/**
 * Bring the signed-in player's row up to date: their current username, or no
 * row at all once they signed out.
 */
export function withHost(seats: SeatDraft[], account: Account | null): SeatDraft[] {
	return seats
		.filter((seat) => !seat.isHost || account)
		.map((seat) => (seat.isHost && account ? { ...seat, name: account.username } : seat));
}

/** The rows that take part: empty ones are ignored. */
export function filledSeats(seats: SeatDraft[]): SeatDraft[] {
	return seats.filter((seat) => seat.name.trim());
}

/** The first problem with the list, or null when the game can start. */
export function seatProblem(seats: SeatDraft[]): SeatProblem | null {
	const filled = filledSeats(seats);
	const taken = new Set<string>();
	for (const seat of filled) {
		const name = seat.name.trim();
		if (name.length < 2) return { message: "A name needs at least 2 characters.", seatId: seat.id };
		if (taken.has(name.toLowerCase())) {
			return { message: `Two players are called ${name}. Please change one name.`, seatId: seat.id };
		}
		taken.add(name.toLowerCase());
	}
	if (filled.length < MIN_SEATS) return { message: "Please name at least 2 players." };
	return null;
}

/** The list as the API wants it, in turn order (POST /games `seats`). */
export function seatsForApi(seats: SeatDraft[]) {
	return filledSeats(seats).map((seat) => {
		if (seat.isHost) return { isHost: true };
		if (seat.linked) return { token: seat.linked.token };
		return { name: seat.name.trim() };
	});
}
