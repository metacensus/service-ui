import { Button, Header, NotFound } from "@metacensus/library-ui";
import { useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { Footer } from "@/components/Footer";
import { publicUrl } from "@/lib/publicUrl";
import { useRouterLink } from "@/lib/routerLink";
import { LOGIN_PATH } from "@/lib/session";

export default function NotFoundPage() {
  const pathname = useLocation({ select: (l) => l.pathname });
  const link = useRouterLink();
  const logIn = link(LOGIN_PATH);
  const [signedIn, setSignedIn] = useState<boolean>();
  useEffect(() => {
    let active = true;
    void apiClient.resume().then(
      (resumed) => { if (active) setSignedIn(resumed); },
      () => { /* A missing page still has a public exit if refresh fails. */ },
    );
    return () => { active = false; };
  }, []);
  const home = signedIn ? link("/dashboard") : { href: publicUrl("/"), linkProps: undefined };

  return (
    <div className="flex min-h-screen flex-col">
      <Header homeHref={home.href} homeLinkProps={home.linkProps} />
      <main className="flex-1 px-4 py-16 lg:py-24">
        <NotFound
          title="No evidence for this page."
          homeHref={home.href}
          homeLinkProps={home.linkProps}
          homeLabel={signedIn ? "Back to dashboard" : "Back to the home page"}
          actions={
            signedIn === false && (
              <Button variant="secondary" href={logIn.href} {...logIn.linkProps}>
                Log in
              </Button>
            )
          }
        >
          <p>
            404: we looked for{" "}
            <code className="break-all font-mono text-base">{pathname}</code>{" "}
            and came up empty. The link may be old, or the address may have a
            typo.
          </p>
        </NotFound>
      </main>
      <Footer />
    </div>
  );
}
