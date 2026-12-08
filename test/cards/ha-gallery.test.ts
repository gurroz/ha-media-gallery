import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactiveElement } from "lit";
import "../../src/ha-gallery.js";
import {
  HaGallery,
  type HaGalleryConfig,
} from "../../src/ha-gallery.js";
import { createFakeHass } from "../helpers/hass.js";
import { folder, image, root, trips } from "../helpers/fixtures.js";
import { deepQuery, deepQueryAll, dispatchInput, settle } from "../helpers/dom.js";

async function createCard(
  browse = { "": root, "media-source://local/trips": trips },
  config: HaGalleryConfig = { type: "custom:ha-gallery", title: "Gallery" }
): Promise<HaGallery> {
  const card = document.createElement("ha-gallery") as HaGallery;
  card.setConfig(config);
  card.hass = createFakeHass({ browse }).hass;
  document.body.append(card);
  await settle(card as unknown as ReactiveElement);
  return card;
}

function q(card: HaGallery, selector: string): Element | null {
  return deepQuery(card.shadowRoot, selector);
}

function qa(card: HaGallery, selector: string): Element[] {
  return deepQueryAll(card.shadowRoot, selector);
}

const securityRootId = "media-source://media_source/local/security";
const terraceId = `${securityRootId}/Терраса`;
const nestedId = `${terraceId}/2026`;
const firstPhotoId = `${terraceId}/2026-12-07_22-15-00_01.jpg`;
const secondPhotoId = `${terraceId}/2026-12-07_22-16-00_02.jpg`;
const nestedPhotoId = `${nestedId}/photo 03.jpg`;

const securityRoot = folder(securityRootId, "Security", [
  folder(terraceId, "Терраса"),
]);
const terrace = folder(terraceId, "Терраса", [
  image(firstPhotoId, "First photo"),
  image(secondPhotoId, "Second photo"),
]);
const nested = folder(nestedId, "2026", [
  image(nestedPhotoId, "Nested photo"),
]);

async function createDeepLinkCard(
  photoQuery: string | null,
  browse: Record<string, ReturnType<typeof folder>> = {
    [securityRootId]: securityRoot,
    [terraceId]: terrace,
    [nestedId]: nested,
  }
): Promise<{ card: HaGallery; calls: Array<Record<string, unknown>> }> {
  const suffix = photoQuery === null ? "" : `?photo=${photoQuery}`;
  history.replaceState({}, "", `/ui-lovelace-minimalist/security${suffix}`);
  const card = document.createElement("ha-gallery") as HaGallery;
  card.setConfig({
    type: "custom:ha-gallery",
    title: "Security archive",
    media_content_id: securityRootId,
  });
  const fake = createFakeHass({ browse });
  card.hass = fake.hass;
  document.body.append(card);
  await settle(card as unknown as ReactiveElement);
  return { card, calls: fake.calls };
}

describe("ha-gallery", () => {
  beforeEach(() => {
    history.replaceState({}, "", "/");
  });

  it("renders browsed folders, images, and videos", async () => {
    const card = await createCard();

    expect(q(card, ".folder-card")?.textContent).toContain("Trips");
    expect(qa(card, ".image-wrap")).toHaveLength(2);
    expect((q(card, "img") as HTMLImageElement | null)?.alt).toBe("Sunset");
    expect(q(card, "video")?.getAttribute("aria-label")).toBe("Movie");
    expect(qa(card, ".slideshow-start")).toHaveLength(1);
    expect(
      q(card, '[aria-label="Start slideshow from this folder"]')
    ).not.toBeNull();
  });

  it("navigates into a folder and back through breadcrumbs", async () => {
    const card = await createCard();
    (q(card, ".folder-card") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);

    expect((q(card, "img") as HTMLImageElement | null)?.alt).toBe("Beach");
    expect(q(card, ".breadcrumb")?.textContent).toContain("Trips");

    (q(card, ".breadcrumb button") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    expect(q(card, ".folder-card")?.textContent).toContain("Trips");
  });

  it("filters folders and media by search text", async () => {
    const card = await createCard();
    const search = q(card, 'input[type="search"]') as HTMLInputElement;
    dispatchInput(search, "sun");
    await settle(card as unknown as ReactiveElement);

    expect(qa(card, ".folder-card")).toHaveLength(0);
    expect(qa(card, ".image-wrap")).toHaveLength(1);
    expect((q(card, "img") as HTMLImageElement | null)?.alt).toBe("Sunset");
  });

  it("cycles image and video visibility independently", async () => {
    const card = await createCard();
    const imageFilter = q(card, '[aria-label="Show images"]') as HTMLElement;
    const videoFilter = q(card, '[aria-label="Show videos"]') as HTMLElement;

    imageFilter.click();
    await settle(card as unknown as ReactiveElement);
    expect(qa(card, ".image-wrap")).toHaveLength(1);
    expect(qa(card, "video")).toHaveLength(1);
    expect(qa(card, "img")).toHaveLength(0);

    imageFilter.click();
    await settle(card as unknown as ReactiveElement);
    videoFilter.click();
    await settle(card as unknown as ReactiveElement);
    expect(qa(card, ".image-wrap")).toHaveLength(1);
    expect(qa(card, "img")).toHaveLength(1);
    expect(qa(card, "video")).toHaveLength(0);
  });

  it("opens and closes the image lightbox", async () => {
    const card = await createCard();
    (q(card, ".image-wrap img") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);

    expect(q(card, ".lightbox")).not.toBeNull();
    (q(card, ".lightbox-close") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    expect(q(card, ".lightbox")).toBeNull();
  });

  it("opens a photo from the URL in its folder context", async () => {
    const { card, calls } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/2026-12-07_22-15-00_01.jpg"
    );

    expect(q(card, ".lightbox")).not.toBeNull();
    expect(q(card, ".lightbox-title")?.textContent).toBe("First photo");
    expect(calls).toContainEqual({
      type: "media_source/resolve_media",
      media_content_id: firstPhotoId,
      expires: 3600,
    });

    (q(card, '[aria-label="Next image"]') as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    expect(q(card, ".lightbox-title")?.textContent).toBe("Second photo");
  });

  it("decodes Cyrillic and spaces in the photo parameter", async () => {
    const { card } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/2026-12-07_22-16-00_02.jpg"
    );
    expect(q(card, ".lightbox-title")?.textContent).toBe("Second photo");
  });

  it("opens a photo from a nested folder", async () => {
    const { card, calls } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/2026/photo%2003.jpg"
    );
    expect(q(card, ".lightbox-title")?.textContent).toBe("Nested photo");
    expect(calls).toContainEqual({
      type: "media_source/browse_media",
      media_content_id: nestedId,
    });
  });

  it("does nothing without a photo parameter", async () => {
    const { card, calls } = await createDeepLinkCard(null);
    expect(q(card, ".lightbox")).toBeNull();
    expect(
      calls.some((call) => call.type === "media_source/resolve_media")
    ).toBe(false);
  });

  it("rejects malformed photo paths", async () => {
    const { card, calls } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0//photo.jpg"
    );
    expect(q(card, ".lightbox")).toBeNull();
    expect(
      calls.some((call) => call.type === "media_source/resolve_media")
    ).toBe(false);
  });

  it("rejects path traversal, including URL-encoded traversal", async () => {
    const raw = await createDeepLinkCard("../secret.jpg");
    expect(q(raw.card, ".lightbox")).toBeNull();

    raw.card.remove();
    const encoded = await createDeepLinkCard("%2E%2E/secret.jpg");
    expect(q(encoded.card, ".lightbox")).toBeNull();

    encoded.card.remove();
    const doubleEncoded = await createDeepLinkCard("%252E%252E/secret.jpg");
    expect(q(doubleEncoded.card, ".lightbox")).toBeNull();
    expect(
      [...raw.calls, ...encoded.calls, ...doubleEncoded.calls].some(
        (call) => call.type === "media_source/resolve_media"
      )
    ).toBe(false);
  });

  it("leaves the gallery open when the photo no longer exists", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card, calls } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/missing.jpg"
    );
    expect(q(card, ".lightbox")).toBeNull();
    expect(q(card, ".folder-card")?.textContent).toContain("Терраса");
    expect(
      calls.some((call) => call.type === "media_source/resolve_media")
    ).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("switches to a new photo when Home Assistant changes location", async () => {
    const { card } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/2026-12-07_22-15-00_01.jpg"
    );
    history.pushState(
      {},
      "",
      "/ui-lovelace-minimalist/security?photo=%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/2026-12-07_22-16-00_02.jpg"
    );
    window.dispatchEvent(new Event("location-changed"));
    await settle(card as unknown as ReactiveElement);

    expect(q(card, ".lightbox-title")?.textContent).toBe("Second photo");
    expect(window.location.hash).toBe("#ha-gallery-lightbox");
  });

  it("closes a stale photo when navigation has no photo parameter", async () => {
    const { card } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/2026-12-07_22-15-00_01.jpg"
    );
    history.pushState({}, "", "/ui-lovelace-minimalist/security");
    window.dispatchEvent(new Event("location-changed"));
    await settle(card as unknown as ReactiveElement);

    expect(q(card, ".lightbox")).toBeNull();
  });

  it("closes a stale photo when the new target does not exist", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { card } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/2026-12-07_22-15-00_01.jpg"
    );
    history.pushState(
      {},
      "",
      "/ui-lovelace-minimalist/security?photo=%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/missing.jpg"
    );
    window.dispatchEvent(new Event("location-changed"));
    await settle(card as unknown as ReactiveElement);

    expect(q(card, ".lightbox")).toBeNull();
    warn.mockRestore();
  });

  it("rejects malformed percent encoding in the photo parameter", async () => {
    const { card, calls } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/%ZZ.jpg"
    );
    expect(q(card, ".lightbox")).toBeNull();
    expect(
      calls.some(
        (call) =>
          call.type === "media_source/browse_media" &&
          call.media_content_id === terraceId
      )
    ).toBe(false);
  });

  it("stays closed after dismissing a deep-linked photo", async () => {
    const { card } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/2026-12-07_22-15-00_01.jpg"
    );
    (q(card, ".lightbox-close") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    await new Promise((resolve) => window.setTimeout(resolve, 120));
    expect(q(card, ".lightbox")).toBeNull();
    expect(q(card, ".folder-card")?.textContent).toContain("Терраса");
  });

  it("reopens the same photo for a later navigation event", async () => {
    const { card } = await createDeepLinkCard(
      "%D0%A2%D0%B5%D1%80%D1%80%D0%B0%D1%81%D0%B0/2026-12-07_22-15-00_01.jpg"
    );
    (q(card, ".lightbox-close") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    await new Promise((resolve) => window.setTimeout(resolve, 120));

    window.dispatchEvent(new Event("location-changed"));
    await settle(card as unknown as ReactiveElement);
    expect(q(card, ".lightbox-title")?.textContent).toBe("First photo");
  });

  it("closes the lightbox on browser back without leaving the gallery", async () => {
    const card = await createCard();
    (q(card, ".image-wrap img") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    expect(q(card, ".lightbox")).not.toBeNull();
    expect(window.location.hash).toBe("#ha-gallery-lightbox");

    const haRouter = vi.fn();
    window.addEventListener("popstate", haRouter);
    window.dispatchEvent(new PopStateEvent("popstate"));
    await settle(card as unknown as ReactiveElement);
    window.removeEventListener("popstate", haRouter);

    expect(haRouter).not.toHaveBeenCalled();
    expect(q(card, ".lightbox")).toBeNull();
    expect(q(card, ".folder-card")?.textContent).toContain("Trips");
  });

  it("focuses the lightbox only when opening", async () => {
    const card = await createCard({
      "": folder("", "Media", [
        image("a.jpg", "A"),
        image("b.jpg", "B"),
      ]),
    });
    (q(card, ".image-wrap img") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    const lightboxHost = card.shadowRoot?.querySelector(
      "ha-gallery-lightbox"
    ) as HTMLElement;
    const lightbox = lightboxHost.shadowRoot?.querySelector(
      ".lightbox"
    ) as HTMLElement;
    expect(lightboxHost.shadowRoot?.activeElement).toBe(lightbox);

    const focusSpy = vi.spyOn(lightbox, "focus");
    (q(card, '[aria-label="Next image"]') as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    expect(focusSpy).not.toHaveBeenCalled();
  });

  it("exits presentation before closing on Escape", async () => {
    const card = await createCard();
    (q(card, ".image-wrap img") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    const lightbox = q(card, ".lightbox") as HTMLElement;

    (q(card, '[aria-label="Enter presentation mode"]') as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    lightbox.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
    );
    await settle(card as unknown as ReactiveElement);
    expect(q(card, ".lightbox")).not.toBeNull();

    lightbox.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
    );
    await settle(card as unknown as ReactiveElement);
    expect(q(card, ".lightbox")).toBeNull();
  });

  it("clears recursive slideshow errors when navigating", async () => {
    const emptyFolder = folder("media-source://local/empty", "Empty", []);
    const emptyRoot = folder("", "Media", [
      folder("media-source://local/empty", "Empty"),
    ]);
    const card = await createCard({
      "": emptyRoot,
      "media-source://local/empty": emptyFolder,
    });

    (
      q(
        card,
        '[aria-label="Play slideshow from this folder and subfolders"]'
      ) as HTMLElement
    ).click();
    await settle(card as unknown as ReactiveElement);
    expect(q(card, ".error")?.textContent).toContain("No images found");

    (q(card, ".folder-card") as HTMLElement).click();
    await settle(card as unknown as ReactiveElement);
    expect(card.shadowRoot?.textContent).not.toContain("No images found");
  });

  it("renders browse and media resolution errors", async () => {
    const failedBrowse = await createCard({});
    expect(q(failedBrowse, ".error")?.textContent).toContain(
      "Missing media source"
    );

    const onlyImage = {
      "": {
        ...root,
        children: [image("broken.jpg", "Broken")],
      },
    };
    const card = document.createElement("ha-gallery") as HaGallery;
    card.setConfig({ type: "custom:ha-gallery" });
    card.hass = createFakeHass({
      browse: onlyImage,
      resolveFailures: new Set(["broken.jpg"]),
    }).hass;
    document.body.append(card);
    await settle(card as unknown as ReactiveElement);
    const error = q(card, ".media-error");
    expect(error?.textContent).toContain("Unable to authorize Broken");
    expect(error?.getAttribute("title")).toContain(
      "Unable to resolve: broken.jpg"
    );
  });

  it("exposes the expected Home Assistant card hooks", () => {
    expect(HaGallery.getStubConfig()).toEqual({
      type: "custom:ha-gallery",
      title: "Gallery",
    });
    expect(HaGallery.getConfigElement().tagName).toBe("HA-GALLERY-EDITOR");
  });
});
