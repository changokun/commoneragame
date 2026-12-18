/** The event form's conversions to and from the API's submission format. */
import { describe, expect, it } from "vitest";
import { EMPTY_VALUES, findTag, submissionFromValues, valuesFromEvent } from "./eventFormValues";

describe("event form values", () => {
	it("turns a BCE year and era into a negative year, and back", () => {
		const event = submissionFromValues({ ...EMPTY_VALUES, title: " Caesar ", year: "44", era: "BCE", month: "3", day: "15", datePrecision: "day" });
		expect(event).toEqual(expect.objectContaining({ title: "Caesar", year: -44, month: 3, day: 15 }));
		expect(valuesFromEvent(event)).toEqual(expect.objectContaining({ year: "44", era: "BCE", month: "3", day: "15" }));
	});

	it("drops a day without a month, and empty source lines", () => {
		const event = submissionFromValues({ ...EMPTY_VALUES, year: "1,969", day: "20", sources: " https://a.example \n\n https://b.example " });
		expect(event.year).toBe(1969);
		expect(event).not.toHaveProperty("month");
		expect(event).not.toHaveProperty("day");
		expect(event.sources).toEqual(["https://a.example", "https://b.example"]);
	});

	it("finds tags whatever their case", () => {
		expect(findTag(" europe ", ["Europe", "Asia"])).toBe("Europe");
		expect(findTag("Atlantis", ["Europe"])).toBeNull();
	});
});
