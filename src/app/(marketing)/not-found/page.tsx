import { Button, Header, NotFound } from "@metacensus/library-ui";
import { useLocation } from "@tanstack/react-router";
import { Footer } from "@/components/Footer";
import { publicUrl } from "@/lib/publicUrl";
import { useRouterLink } from "@/lib/routerLink";
import { LOGIN_PATH } from "@/lib/session";

export default function NotFoundPage() {
  const pathname = useLocation({ select: (l) => l.pathname });
  const logIn = useRouterLink()(LOGIN_PATH);

  return (
    <div className="flex min-h-screen flex-col">
      <Header homeHref={publicUrl("/")} />
      <main className="flex-1 px-4 py-16 lg:py-24">
        <NotFound
          title="No evidence for this page."
          homeHref={publicUrl("/")}
          homeLabel="Back to the home page"
          actions={
            <Button variant="secondary" href={logIn.href} {...logIn.linkProps}>
              Log in
            </Button>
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
