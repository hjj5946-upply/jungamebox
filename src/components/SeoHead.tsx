import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { SEO_PAGES, SITE, SITE_NAME } from "../data/seo";

const setAttr = (selector: string, name: string, value: string) =>
  document.head.querySelector(selector)?.setAttribute(name, value);

/** 화면을 옮길 때마다 제목과 검색용 정보를 그 화면에 맞춘다 */
export default function SeoHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = pathname.replace(/\/+$/, "") || "/";
    const page = SEO_PAGES.find((item) => item.path === path);
    const title = page?.title ?? SITE_NAME;
    const url = SITE + path;
    document.title = title;
    // 목록에 없는 주소(없는 페이지, 숨긴 게임)는 검색에 올리지 않는다
    setAttr('meta[name="robots"]', "content", page ? "index, follow, max-image-preview:large" : "noindex");
    setAttr('link[rel="canonical"]', "href", url);
    setAttr('link[rel="alternate"]', "href", url);
    setAttr('meta[property="og:url"]', "content", url);
    setAttr('meta[property="og:title"]', "content", title);
    setAttr('meta[name="twitter:title"]', "content", title);
    if (!page) return;
    setAttr('meta[name="description"]', "content", page.description);
    setAttr('meta[property="og:description"]', "content", page.description);
    setAttr('meta[name="twitter:description"]', "content", page.description);
  }, [pathname]);

  return null;
}
