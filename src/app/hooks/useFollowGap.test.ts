import { nextSpeed } from "./useFollowGap";

/** Scroll in frames of 1/60 second. `targetAt` says where the target is at a time. */
function follow(targetAt: (seconds: number) => number, duration = 30) {
	let [position, speed] = [0, 0];
	const speeds: number[] = [];
	for (let frame = 0; frame < duration * 60; frame += 1) {
		speed = nextSpeed(targetAt(frame / 60) - position, speed, 1 / 60);
		position += speed / 60;
		speeds.push(speed);
		if (Math.abs(targetAt(frame / 60) - position) < 1) break;
	}
	return { position, speeds, seconds: speeds.length / 60 };
}
const biggestChange = (speeds: number[]) => Math.max(...speeds.map((speed, i) => Math.abs(speed - (speeds[i - 1] ?? 0))));

it("moves one card slowly, without shooting past it", () => {
	const { position, speeds, seconds } = follow(() => 220);
	expect(position).toBeGreaterThan(218);
	expect(position).toBeLessThanOrEqual(220);
	expect(Math.max(...speeds)).toBeLessThanOrEqual(220);
	expect(seconds).toBeGreaterThan(1.5);
	expect(seconds).toBeLessThan(5);
});

it("catches up from far away in reasonable time", () => {
	expect(follow(() => -3000).seconds).toBeLessThan(14);
	expect(Math.max(...follow(() => 3000).speeds)).toBeLessThan(900);
});

it("turns around gradually when the other player does", () => {
	const { speeds } = follow((seconds) => (seconds < 1.5 ? 900 : -200));
	expect(Math.min(...speeds)).toBeLessThan(0);
	// Never more than 400 pixels per second per second, or a little more when slowing down
	expect(biggestChange(speeds)).toBeLessThan(8);
});
