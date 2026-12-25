import { SubmitButton } from "@/app/brand/submit-button";
import { ar } from "@/lib/i18n";
import Link from "@/app/brand/pending-link";
import Image from "next/image";
import { Wordmark } from "../brand/wordmark";
import banner from "../brand/sign-in.png";
import { redirectToApp } from "@/server/app-redirect";
import { username } from "@/lib/inputs";
import { db } from "@/server/db";
import { currentUser } from "@/server/session";
import { workspaceHome } from "@/lib/workspace-home";
import { identify, signIn } from "./actions";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string; username?: string }>;
}) {
  const signedIn = await currentUser();
  if (signedIn) return redirectToApp(workspaceHome(signedIn.role));
  const query = await searchParams;
  const handle = username.safeParse(query.username);
  const user = handle.success
    ? await db.user.findUnique({
        where: { username: handle.data },
        select: { pinHash: true, active: true },
      })
    : null;
  const enroll =
    process.env.REQUIRE_PROVISIONED_PIN !== "true" &&
    user?.active === true &&
    user.pinHash === null;
  return (
    <main className="sign-in">
      <div className="desk narrow sign-in-panel">
        <Wordmark />
        <header>
          <p>{ar.appName}</p>
          <h1>{ar.login}</h1>
        </header>
        <form
          action={handle.success ? signIn.bind(null, enroll) : identify}
          className="fields"
        >
          <label>
            {ar.username}
            <input
              name="username"
              maxLength={80}
              autoComplete="username"
              defaultValue={handle.data}
              readOnly={handle.success}
              required
              dir="ltr"
            />
          </label>
          {handle.success && (
            <label>
              {enroll ? ar.loginSetPin : ar.pin}
              <input
                type="password"
                inputMode="numeric"
                minLength={4}
                maxLength={6}
                name="pin"
                required
                autoComplete={enroll ? "new-password" : "current-password"}
                dir="ltr"
              />
            </label>
          )}
          {query.failed === "1" && <p role="alert">{ar.loginError}</p>}
          <SubmitButton pendingLabel={ar.pending.login}>
            {handle.success ? ar.login : ar.loginContinue}
          </SubmitButton>
          {handle.success && (
            <Link href="/login">{ar.loginChangeUsername}</Link>
          )}
        </form>
      </div>
      <div className="sign-in-image">
        <Image
          src={banner}
          alt=""
          fill
          sizes="(max-width: 52rem) 0px, 55vw"
          priority
        />
      </div>
    </main>
  );
}
