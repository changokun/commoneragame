import { createBrowserRouter } from "react-router";
import { RootLayout } from "./components/RootLayout";
import { PUBLIC_ROUTES } from "./publicRoutes";
import { AdminLayout } from "./components/AdminLayout";
import { GameSettingsPage } from "./pages/GameSettingsPage";
import { JoinGamePage } from "./pages/JoinGamePage";
import { AdminPage } from "./pages/admin/AdminPage";
import { AdminLoginPage } from "./pages/admin/AdminLoginPage";
import { EditTagPage } from "./pages/admin/tags/EditTagPage";
import { TagsPage } from "./pages/admin/tags/TagsPage";
import { EventsPage } from "./pages/admin/events/EventsPage";
import { EditEventPage } from "./pages/admin/events/EditEventPage";
import { PresetsPage } from "./pages/admin/presets/PresetsPage";
import { EditPresetPage } from "./pages/admin/presets/EditPresetPage";
import { StatsPage } from "./pages/admin/stats/StatsPage";
import { PlayPage } from "./pages/PlayPage";
import { SignInPage } from "./pages/SignInPage";
import { AccountPage } from "./pages/AccountPage";
import { MyEventsPage } from "./pages/MyEventsPage";
import { AddEventPage } from "./pages/AddEventPage";
import { MyEventPage } from "./pages/MyEventPage";


export const router = createBrowserRouter([
	{
		path: "/",
		Component: RootLayout,
		children: [
			// Home, about, education...: the pages search engines may list
			...PUBLIC_ROUTES,
			{ path: "join-game/:code?", Component: JoinGamePage },
			{ path: "join-game/:code/settings", Component: GameSettingsPage },
			{ path: "play/:gameId?", Component: PlayPage },
			{ path: "sign-in", Component: SignInPage },
			{ path: "account", Component: AccountPage },
			{ path: "my-events", Component: MyEventsPage },
			{ path: "my-events/new", Component: AddEventPage },
			{ path: "my-events/:id", Component: MyEventPage },
			{ path: "*", Component: () => <div>404 - Page not found</div> },
		],
	},
	{
		path: "/admin/login",
		element: <AdminLoginPage />,
	},
	{
		// Every signed-in admin page goes in here: AdminLayout checks the login
		// and shows the admin navigation above the page.
		path: "/admin",
		Component: AdminLayout,
		children: [
			{ index: true, Component: AdminPage },
			{ path: "tags", Component: TagsPage },
			{ path: "tags/edit/:id", Component: EditTagPage },
			{ path: "events", Component: EventsPage },
			{ path: "events/edit/:id", Component: EditEventPage },
			{ path: "presets", Component: PresetsPage },
			{ path: "presets/new", Component: EditPresetPage },
			{ path: "presets/edit/:id", Component: EditPresetPage },
			{ path: "stats", Component: StatsPage },
		],
	},
]);
