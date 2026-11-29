import { getCollection } from "astro:content";
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
	vi,
} from "vitest";
import LinkCard from "../../src/components/LinkCard.astro";
import {
	createContainer,
	parseHtml,
	renderHtml,
	startHtmlServer,
} from "../helpers/html";
import { nonEmpty } from "../helpers/posts";

describe("LinkCard", () => {
	let server: Awaited<ReturnType<typeof startHtmlServer>>;

	beforeAll(async () => {
		server = await startHtmlServer({
			"/docs": {
				body: `<html><head>
					<meta property="og:title" content="Getting Started">
					<meta property="og:description" content="ドキュメントの説明">
					<meta property="og:image" content="https://example.com/docs.png">
				</head></html>`,
			},
		});
	});

	afterAll(() => server.close());

	test("ビルド時にリンク先の OGP を取得し、外部リンクのカードとして描画する", async () => {
		const container = await createContainer();
		const url = `${server.origin}/docs`;
		const document = parseHtml(
			await container.renderToString(LinkCard, { props: { url } }),
		);

		const card = document.querySelector("a");
		expect(card?.getAttribute("href")).toBe(url);
		expect(card?.getAttribute("target")).toBe("_blank");
		expect(card?.getAttribute("rel")).toBe("noreferrer");

		expect(card?.textContent).toContain("Getting Started");
		expect(card?.textContent).toContain("ドキュメントの説明");
		expect(card?.textContent).toContain(server.host);
		expect(document.querySelector('img[alt="ogp"]')?.getAttribute("src")).toBe(
			"https://example.com/docs.png",
		);
		expect(
			document.querySelector('img[alt="favicon"]')?.getAttribute("src"),
		).toBe(`https://www.google.com/s2/favicons?domain=${server.host}`);
	});

	test("OGP を取得できなくても URL・ホスト名・favicon でカードを描画し、OGP 画像は出さない", async () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});
		const container = await createContainer();
		const url = `${server.origin}/not-found`;
		const document = parseHtml(
			await container.renderToString(LinkCard, { props: { url } }),
		);
		consoleError.mockRestore();

		const card = document.querySelector("a");
		expect(card?.getAttribute("href")).toBe(url);
		expect(card?.textContent).toContain(url);
		expect(card?.textContent).toContain(server.host);
		expect(
			document.querySelector('img[alt="favicon"]')?.getAttribute("src"),
		).toBe(`https://www.google.com/s2/favicons?domain=${server.host}`);
		expect(document.querySelector('img[alt="ogp"]')).toBeNull();
	});

	describe("自サイトの URL", () => {
		const renderCard = (url: string) =>
			renderHtml(LinkCard, { props: { url } });

		beforeEach(() => {
			const fetch = vi
				.spyOn(globalThis, "fetch")
				.mockRejectedValue(new Error("自サイトへ通信してはいけない"));
			return () => {
				const calls = [...fetch.mock.calls];
				fetch.mockRestore();
				expect(calls).toEqual([]);
			};
		});

		test.each(["", "#heading", "?ref=card"])(
			"公開記事 (URL の末尾: '%s') は通信せず、記事データからカードを描画する",
			async (suffix) => {
				const [post] = nonEmpty(
					await getCollection("posts", ({ data }) => data.published),
				);
				const url = `https://f0reth.net/blog/${post.id}${suffix}`;
				const document = parseHtml(await renderCard(url));

				expect(document.querySelector("a")?.getAttribute("href")).toBe(url);
				expect(document.querySelector(".title")?.textContent).toBe(
					post.data.title,
				);
				expect(document.querySelector(".description")?.textContent).toBe(
					post.data.description,
				);
				expect(document.querySelector(".host")?.textContent?.trim()).toBe(
					"f0reth.net",
				);
				expect(
					document.querySelector('img[alt="ogp"]')?.getAttribute("src"),
				).toBe(`/ogps/${post.id}.png`);
				expect(
					document.querySelector('img[alt="favicon"]')?.getAttribute("src"),
				).toBe("/favicon.ico");
			},
		);

		test("下書き・存在しない記事・記事以外のページは、通信せずエラーにする", async () => {
			const [draft] = nonEmpty(
				await getCollection("posts", ({ data }) => !data.published),
			);

			for (const path of [`blog/${draft.id}`, "blog/not-found", "about"]) {
				const url = `https://f0reth.net/${path}`;
				await expect(renderCard(url)).rejects.toThrow(
					`LinkCard のリンク先が公開記事ではありません: ${url}`,
				);
			}
		});
	});
});
