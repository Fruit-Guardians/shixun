import type { Metadata, Viewport } from 'next';
import { THEME_INIT_SCRIPT } from '#web';
// 字体随站点自托管（Vite 打包进静态资源），不依赖 Google Fonts——统一采用 JetBrains Mono Variable 搭配系统中文无衬线回退。
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/jetbrains-mono/wght-italic.css';
import './globals.css';

export const metadata: Metadata = {
  title: '拾讯 · 每日技术观察',
  description: '来自开发者、研究员与开源社区的每日技术情报。保留原文，认真阅读。',
  icons: { icon: '/favicon.svg' },
  metadataBase: new URL('https://daily-tech-observer.breezy-spool-0232.chatgpt.site'),
};

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
