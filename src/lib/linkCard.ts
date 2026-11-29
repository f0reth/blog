import { SiteConfig } from "../../site.config";
import { fetchOgp, type Ogp } from "./fetchOgp";
import { getPosts } from "./posts";

const siteHost = new URL(SiteConfig.url).host;

/**
 * LinkCard に表示する情報を返す。外部サイトはリンク先の OGP を取得し、自サイトの記事は通信せず記事データから作る。
 * 公開中のサイトから取得すると、アクセスを拒否されることがあるうえ、今回のビルドで公開する内容も反映されないため
 */
export const getLinkCardData = async (url: string): Promise<Ogp> => {
	const { host, pathname } = new URL(url);
	if (host !== siteHost) return fetchOgp(url);

	const post = (await getPosts()).find(({ id }) => pathname === `/blog/${id}`);
	if (!post) {
		throw new Error(`LinkCard のリンク先が公開記事ではありません: ${url}`);
	}
	return {
		title: post.data.title,
		description: post.data.description,
		image: `/ogps/${post.id}.png`,
		host,
		favicon: "/favicon.ico",
	};
};
