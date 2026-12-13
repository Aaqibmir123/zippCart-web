import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return { name: "ZippCart Workspace", short_name: "ZippCart", start_url: "/", scope: "/",
    display: "standalone", background_color: "#ffffff", theme_color: "#7139F5" };
}
