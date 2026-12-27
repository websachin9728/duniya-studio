import { currentUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import Landing from "@/components/landing";

export default async function Home() {
  const [user, name] = await Promise.all([currentUser(), getSetting(0, "site_name")]);
  return <Landing loggedIn={Boolean(user)} name={name || "Duniya Studio"} />;
}
