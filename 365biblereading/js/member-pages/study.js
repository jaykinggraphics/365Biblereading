import { initDailyStudy, saveDailyNote, getCurrentPassage } from '../features/daily-study.js';
import { createBibleReader } from '../bible/reader.js';

const reader=createBibleReader({
  getDailyChapter:()=>{
    const passage=getCurrentPassage();
    const ref=passage?.reference || document.getElementById('studyChapterTitle')?.textContent || 'Genesis 1';
    const match=String(ref).match(/^(.+?)\s+(\d+)$/);
    return match?{bookName:match[1],chapterNumber:match[2]}:{bookName:'Genesis',chapterNumber:'1'};
  }
});
reader.init();
initDailyStudy();
document.getElementById('saveDailyNote')?.addEventListener('click',saveDailyNote);
