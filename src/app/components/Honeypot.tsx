/** The hidden field's name in the form, and in the request to the API. */
const FIELD = "hp_topic";

/**
 * Honeypot: a field for programs that fill in everything.
 *
 * People never see it, so any text in it means a program filled in the form,
 * and the API treats that as spam. Put it inside a <form>, and read it with
 * readHoneypot() when the form is submitted.
 *
 * It's moved off the screen, since some programs skip fields with
 * display: none. aria-hidden and tabIndex keep it away from screen readers and
 * the Tab key.
 *
 * @param id - must be unique on the page
 */
export function Honeypot({ id }: { id: string }) {
	return (
		<div aria-hidden="true" className="absolute -left-[9999px]">
			<label htmlFor={id}>Leave this empty</label>
			<input id={id} name={FIELD} type="text" tabIndex={-1} autoComplete="off" />
		</div>
	);
}

/**
 * What's in the form's hidden field; "" for people.
 *
 * Read straight from the form, not from React state: some programs change the
 * page's fields without React noticing.
 */
export function readHoneypot(form: HTMLFormElement): string {
	return String(new FormData(form).get(FIELD) ?? "");
}
