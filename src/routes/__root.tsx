import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import appCss from "../styles.css?url";

const APP_NAME = "thisisummam";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: `${APP_NAME} — treasure collection` },
      {
        name: "description",
        content: "A personal collection of websites and tools. Pick a card and open it.",
      },
      { name: "theme-color", content: "#000000" },
      {
        name: "google-site-verification",
        content: "QkjjH4sTwbRBvBTy86r3_ffkfwsjVgPaq9Up3mvtIV4",
      },
    ],
    links: [
   	 { rel: "icon", type: "image/png", sizes: "48x48", href: "/favicon-48x48.png" },
  	 { rel: "icon", type: "image/png", sizes: "192x192", href: "/favicon.png" },
  	 { rel: "icon", href: "/favicon.ico" },
 	 { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
 	 { rel: "stylesheet", href: appCss },
  	 { rel: "manifest", href: "/__grok/manifest.webmanifest" },
	],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('thisisummam-theme')==='light')document.documentElement.classList.add('light')}catch(e){}",
          }}
        />
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <AuthProvider>
          <Outlet />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
