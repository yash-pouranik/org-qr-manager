export type RunnerLanguage = 'en' | 'hi'

export const RUNNER_TRANSLATIONS = {
  en: {
    portalBadge: 'Organization Assessment Portal',
    loading: 'Loading Assessment...',
    unavailableTitle: 'Assessment Unavailable',
    invalidLink: 'Invalid assessment link.',
    submittedTitle: 'Assessment Submitted!',
    submittedDefault:
      'Thank you for completing the assessment! Our team will review the responses and contact the winners.',
    alreadySubmitted:
      'Thank you! You have already submitted this assessment. Our team will contact the winners.',
    pausedTitle: 'Assessment Paused',
    notOpenTitle: 'Assessment Not Yet Open',
    draftDesc: 'This assessment is currently in draft mode.',
    pausedDesc:
      'This assessment is temporarily paused by the administrator. Please check back shortly.',
    opensOn: 'Opens on',
    closedTitle: 'Assessment Window Closed',
    closedDesc: 'The entry window ended on',
    instructionsTitle: 'Test Instructions & Rules',
    instructionsSubtitle: 'Please read all instructions carefully before clicking Start Test.',
    chooseLangLabel: 'Preferred Test Language',
    totalQuestions: 'Total Questions',
    totalTestTime: 'Total Test Time',
    perQuestion: 'Per Question',
    perQuestionFallback: 'Per-question server timer',
    secPerQuestion: 'sec / question',
    untimed: 'Untimed',
    timerRuleTitle: 'Strict Per-Question Timer:',
    timerRuleDesc:
      'Each question has its own countdown timer enforced by the server. When time runs out, your answer is auto-submitted and the test moves to the next question.',
    resumeRuleTitle: 'Resume Policy:',
    resumeRuleDesc:
      'If your internet disconnects or you accidentally refresh, re-open this link and enter your registered phone/email to resume from the exact question and remaining server time.',
    proctorRuleTitle: 'App & Tab Switch Monitoring:',
    proctorRuleDesc:
      'Switching to another app on your phone, minimizing the browser, or changing tabs is automatically tracked and recorded in your submission report.',
    identifierLabel: 'Registered Mobile Number or Email',
    identifierPlaceholder: 'e.g. 9876543210 or name@example.com',
    identifierRequired: 'Please enter your registered phone number or email.',
    verifyingBtn: 'Verifying & Starting...',
    startBtn: 'Start / Resume Test',
    questionOf: (curr: number, total: number) => `Question ${curr} of ${total}`,
    switchesBadge: (count: number) => `Switches: ${count}`,
    participantLabel: 'Participant:',
    selectAllApply: 'Select all that apply',
    shortPlaceholder: 'Type your short answer here...',
    longPlaceholder: 'Write your detailed response here...',
    savingBtn: 'Saving...',
    submitBtn: 'Submit Assessment',
    nextBtn: 'Save & Next Question',
    switchToast: (count: number) =>
      `App / Tab switch detected (#${count}). This activity is recorded.`,
    timeUpToast: "Time's up! Moving to next question...",
  },
  hi: {
    portalBadge: 'संगठन मूल्यांकन पोर्टल',
    loading: 'परीक्षा लोड हो रही है...',
    unavailableTitle: 'परीक्षा उपलब्ध नहीं है',
    invalidLink: 'अमान्य परीक्षा लिंक।',
    submittedTitle: 'परीक्षा सफलतापूर्वक जमा हो गई!',
    submittedDefault:
      'परीक्षा पूरी करने के लिए धन्यवाद! हमारी टीम आपके उत्तरों की समीक्षा करके विजेताओं से संपर्क करेगी।',
    alreadySubmitted:
      'धन्यवाद! आप यह परीक्षा पहले ही जमा कर चुके हैं। हमारी टीम विजेताओं से संपर्क करेगी।',
    pausedTitle: 'परीक्षा अस्थायी रूप से रोकी गई है',
    notOpenTitle: 'परीक्षा अभी शुरू नहीं हुई है',
    draftDesc: 'यह परीक्षा अभी ड्राफ्ट मोड में है।',
    pausedDesc:
      'यह परीक्षा व्यवस्थापक द्वारा अस्थायी रूप से रोकी गई है। कृपया थोड़ी देर बाद पुनः प्रयास करें।',
    opensOn: 'खुलने का समय:',
    closedTitle: 'परीक्षा की समय-सीमा समाप्त',
    closedDesc: 'प्रवेश का समय समाप्त हो गया:',
    instructionsTitle: 'परीक्षा के निर्देश और नियम',
    instructionsSubtitle: 'परीक्षा शुरू करने से पहले कृपया सभी निर्देश ध्यान से पढ़ें।',
    chooseLangLabel: 'परीक्षा की भाषा चुनें',
    totalQuestions: 'कुल प्रश्न',
    totalTestTime: 'कुल समय',
    perQuestion: 'प्रति प्रश्न समय',
    perQuestionFallback: 'प्रति प्रश्न सर्वर टाइमर',
    secPerQuestion: 'सेकंड / प्रश्न',
    untimed: 'बिना समय सीमा',
    timerRuleTitle: 'प्रति-प्रश्न सख्त टाइमर:',
    timerRuleDesc:
      'प्रत्येक प्रश्न का अपना सर्वर-नियंत्रित टाइमर है। समय समाप्त होने पर आपका उत्तर स्वतः जमा हो जाएगा और अगला प्रश्न खुल जाएगा।',
    resumeRuleTitle: 'पुनः शुरू (Resume) नीति:',
    resumeRuleDesc:
      'यदि इंटरनेट कट जाए या पेज रिफ्रेश हो जाए, तो इसी लिंक को दोबारा खोलकर अपना पंजीकृत मोबाइल नंबर/ईमेल दर्ज करें — आप ठीक उसी प्रश्न और बचे हुए समय से जारी रख पाएंगे।',
    proctorRuleTitle: 'ऐप और टैब स्विच निगरानी:',
    proctorRuleDesc:
      'परीक्षा के दौरान फोन में कोई दूसरा ऐप खोलना, ब्राउज़र मिनिमाइज़ करना या टैब बदलना स्वतः रिकॉर्ड किया जाता है।',
    identifierLabel: 'पंजीकृत मोबाइल नंबर या ईमेल',
    identifierPlaceholder: 'उदा. 9876543210 या name@example.com',
    identifierRequired: 'कृपया अपना पंजीकृत मोबाइल नंबर या ईमेल दर्ज करें।',
    verifyingBtn: 'सत्यापित कर रहे हैं...',
    startBtn: 'परीक्षा शुरू / जारी रखें',
    questionOf: (curr: number, total: number) => `प्रश्न ${curr} / ${total}`,
    switchesBadge: (count: number) => `ऐप स्विच: ${count}`,
    participantLabel: 'प्रतिभागी:',
    selectAllApply: 'एक या अधिक सही विकल्प चुनें',
    shortPlaceholder: 'अपना संक्षिप्त उत्तर यहाँ लिखें...',
    longPlaceholder: 'अपना विस्तृत उत्तर यहाँ लिखें...',
    savingBtn: 'सहेजा जा रहा है...',
    submitBtn: 'परीक्षा जमा करें',
    nextBtn: 'सहेजें और अगला प्रश्न',
    switchToast: (count: number) =>
      `ऐप / टैब बदलना पकड़ा गया (#${count})। यह गतिविधि रिकॉर्ड की जा रही है।`,
    timeUpToast: 'समय समाप्त! अगले प्रश्न पर जा रहे हैं...',
  },
} as const

export function formatRunnerDuration(totalSec: number, lang: RunnerLanguage): string {
  const t = RUNNER_TRANSLATIONS[lang]
  if (!totalSec || totalSec <= 0) return t.untimed
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  if (lang === 'hi') {
    if (mins === 0) return `${secs} सेकंड`
    if (secs === 0) return `${mins} मिनट`
    return `${mins} मिनट ${secs} सेकंड`
  }
  if (mins === 0) return `${secs} sec`
  if (secs === 0) return `${mins} min`
  return `${mins} min ${secs} sec`
}
