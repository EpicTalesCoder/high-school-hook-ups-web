// Keep every runtime asset request in the same deploy version as the entry module.
// The deploy workflow replaces __BUILD_VERSION__ in the static files it publishes.
function getEntryVersion() {
  if (typeof document === "undefined") return "";
  const script = document.querySelector('script[data-huhs-entry="main"]');
  if (!script) return "";
  const src = script.getAttribute("src") || script.src || "";
  if (!src) return "";
  try {
    const version = new URL(src, document.baseURI || window.location.href).searchParams.get("v") || "";
    const sourcePlaceholder = "__BUILD_" + "VERSION__";
    return version === sourcePlaceholder ? "" : version;
  } catch {
    return "";
  }
}

export function versionedAssetUrl(url) {
  const version = getEntryVersion();
  if (!version || typeof url !== "string" || !url) return url;
  const hashIndex = url.indexOf("#");
  const pathAndQuery = hashIndex < 0 ? url : url.slice(0, hashIndex);
  const hash = hashIndex < 0 ? "" : url.slice(hashIndex);
  const queryIndex = pathAndQuery.indexOf("?");
  const pathname = queryIndex < 0 ? pathAndQuery : pathAndQuery.slice(0, queryIndex);
  const query = queryIndex < 0 ? "" : pathAndQuery.slice(queryIndex + 1);
  const params = new URLSearchParams(query);
  params.set("v", version);
  return `${pathname}?${params.toString()}${hash}`;
}
