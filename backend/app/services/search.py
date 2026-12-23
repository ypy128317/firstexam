"""联网搜索服务：Bing RSS（国内可直连）优先 → DuckDuckGo HTML 备用 → 离线模拟兜底。"""

import html
import logging
import re
import xml.etree.ElementTree as ET
from urllib.parse import parse_qs, quote, urlparse

import httpx

logger = logging.getLogger(__name__)

_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
)

_RESULT_LINK_RE = re.compile(
    r'<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>(.*?)</a>',
    re.S | re.I,
)
_RESULT_SNIPPET_RE = re.compile(
    r'<[a-z]+[^>]*class="[^"]*result__snippet[^"]*"[^>]*>(.*?)</(?:a|div|span)>',
    re.S | re.I,
)
_TAG_RE = re.compile(r"<[^>]+>")


def _clean(text: str) -> str:
    text = _TAG_RE.sub("", text)
    text = html.unescape(text)
    return " ".join(text.split())


def _resolve_url(href: str) -> str:
    """还原 DuckDuckGo 跳转链接中的真实地址。"""
    href = html.unescape(href).strip()
    if href.startswith("//"):
        href = "https:" + href
    parsed = urlparse(href)
    if parsed.path.startswith("/l/"):
        target = parse_qs(parsed.query).get("uddg")
        if target:
            return target[0]
    return href


def _parse_html(body: str) -> list[dict]:
    links = _RESULT_LINK_RE.findall(body)
    snippets = _RESULT_SNIPPET_RE.findall(body)
    results: list[dict] = []
    for index, (href, title_html) in enumerate(links):
        title = _clean(title_html)
        url = _resolve_url(href)
        snippet = _clean(snippets[index]) if index < len(snippets) else ""
        if title and url.startswith("http"):
            results.append({"title": title, "url": url, "snippet": snippet})
    return results


def _fallback_results(query: str) -> list[dict]:
    """搜索服务不可用时的离线模拟结果，保证对话继续且来源可点击。"""
    encoded = quote(query)
    return [
        {
            "title": f"{query} - Bing 搜索",
            "url": f"https://www.bing.com/search?q={encoded}",
            "snippet": "离线模拟搜索结果：当前未能连接实时搜索服务，可点击链接在浏览器中搜索。",
        },
        {
            "title": f"{query} - 百度搜索",
            "url": f"https://www.baidu.com/s?wd={encoded}",
            "snippet": "离线模拟搜索结果：模型将结合自身知识回答，联网恢复后会自动引用真实网页。",
        },
    ]


def _parse_bing_rss(xml_text: str) -> list[dict]:
    """解析 Bing RSS（format=rss）返回的 item 列表。"""
    results: list[dict] = []
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return []
    for item in root.iter("item"):
        title = _clean(item.findtext("title") or "")
        url = (item.findtext("link") or "").strip()
        snippet = _clean(item.findtext("description") or "")
        if title and url.startswith("http"):
            results.append({"title": title, "url": url, "snippet": snippet})
    return results


async def _bing_rss(query: str) -> list[dict]:
    """主通道：Bing RSS 搜索（cn.bing.com 国内可直连）。"""
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(6.0, connect=4.0),
            follow_redirects=True,
            headers={"User-Agent": _USER_AGENT},
        ) as client:
            response = await client.get(
                "https://cn.bing.com/search",
                params={"format": "rss", "q": query},
            )
            response.raise_for_status()
            return _parse_bing_rss(response.text)
    except Exception as exc:
        logger.warning("Bing 搜索失败：%s", exc)
        return []


async def _duckduckgo(query: str) -> list[dict]:
    """备用通道：DuckDuckGo HTML 版。"""
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(6.0, connect=4.0),
            follow_redirects=True,
            headers={"User-Agent": _USER_AGENT},
        ) as client:
            response = await client.post(
                "https://html.duckduckgo.com/html/",
                data={"q": query, "kl": "cn-zh"},
            )
            response.raise_for_status()
            return _parse_html(response.text)
    except Exception as exc:  # 网络异常、超时、解析失败均降级
        logger.warning("DuckDuckGo 搜索失败：%s", exc)
        return []


async def web_search(query: str, max_results: int = 5) -> list[dict]:
    """执行联网搜索，返回 [{title, url, snippet}]。"""
    query = (query or "").strip()
    if not query:
        return []
    for provider in (_bing_rss, _duckduckgo):
        results = await provider(query)
        if results:
            return results[:max_results]
    logger.warning("所有搜索通道均不可用，降级为本地模拟结果")
    return _fallback_results(query)[:max_results]
