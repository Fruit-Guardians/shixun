import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

const SHOW_TOP_AFTER_PX = 700;
const SECTION_OFFSET_PX = 140;

/** 滚过一屏多之后显示「回到顶部」。 */
export function useShowBackToTop(): boolean {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const update = () => setShow(scrollY > SHOW_TOP_AFTER_PX);
    const frame = requestAnimationFrame(update);
    addEventListener('scroll', update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', update);
    };
  }, []);
  return show;
}

/**
 * 阅读进度条与双层目录高亮（章节 h2 + 重点动态 story-N）。
 * 顶部进度条直接写 DOM；百分比、当前章节与当前动态仅在值真正变化时更新状态。
 */
export function useReadingProgress(content: RefObject<HTMLElement | null>, readyKey?: string) {
  const bar = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState('');
  const [activeStory, setActiveStory] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);

  useEffect(() => {
    const update = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const ratio = max > 0 ? Math.max(0, Math.min(1, scrollY / max)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${ratio})`;
      setProgressPercent(Math.round(ratio * 100));

      let currentSection = '';
      for (const heading of content.current?.querySelectorAll<HTMLElement>('h2[id]') ?? []) {
        if (heading.getBoundingClientRect().top < SECTION_OFFSET_PX) currentSection = heading.id;
      }
      setActiveSection(currentSection);

      let currentStory = '';
      if (!currentSection || currentSection === 'section-0') {
        for (const storyHeading of content.current?.querySelectorAll<HTMLElement>('h3[id^="story-"]') ?? []) {
          if (storyHeading.getBoundingClientRect().top < SECTION_OFFSET_PX + 40) currentStory = storyHeading.id;
        }
      }
      setActiveStory(currentStory);
    };
    const frame = requestAnimationFrame(update);
    addEventListener('scroll', update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', update);
    };
  }, [content, readyKey]);

  return { bar, activeSection, activeStory, progressPercent };
}
