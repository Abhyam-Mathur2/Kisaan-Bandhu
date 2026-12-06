import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { STORAGE_KEYS } from "../data/storageKeys";
import { APP_LANGUAGES } from "../data/appLanguages";

const LanguageContext = createContext(null);

const translations = {
  en: {
    navHome: "Home",
    navFeatures: "Features",
    navLogin: "Login",
    navGetStarted: "Get Started",
    dashboardTitle: "Dashboard",
    voiceAssistant: "Voice Assistant",
    cropRecommendation: "Crop Recommendation",
    diseaseDetection: "Disease Detection",
    climateRisk: "Climate Risk",
    weather: "Weather",
    alerts: "Alerts",
    finance: "Finance",
    marketInsights: "Market Insights",
    settings: "Settings",
    logout: "Logout",
    offlineBanner: "Offline mode: showing saved data where available.",
    backToHome: "Back to Home",
    welcomeBack: "Welcome Back",
    continueJourney: "Continue your smart farming journey",
    phoneNumber: "Phone Number",
    password: "Password",
    forgotPassword: "Forgot Password?",
    signIn: "Sign In",
    noAccount: "Don't have an account?",
    createAccount: "Create Account",
    getStartedTitle: "Get Started",
    joinFarmers: "Join thousands of smart farmers today",
    fullName: "Full Name",
    alreadyAccount: "Already have an account?",
    login: "Login",
    nextGenAssistant: "Next-Gen Farming Assistant",
    landingTagline: "A smart farming companion that thinks for you. AI-powered crop recommendations, disease detection, and climate insights.",
    launchDashboard: "Launch Dashboard",
    joinCommunity: "Join Community",
    smartRecs: "Smart Recs",
    smartRecsDesc: "AI analyzed soil and climate",
    healthGuard: "Health Guard",
    healthGuardDesc: "Instant crop disease detection",
    realtime: "Real-time",
    realtimeDesc: "Live market and weather data",
  },
  hi: {
    navHome: "होम",
    navFeatures: "फ़ीचर्स",
    navLogin: "लॉगिन",
    navGetStarted: "शुरू करें",
    dashboardTitle: "डैशबोर्ड",
    voiceAssistant: "आवाज़ सहायक",
    cropRecommendation: "फसल सुझाव",
    diseaseDetection: "रोग पहचान",
    climateRisk: "जलवायु जोखिम",
    weather: "मौसम",
    alerts: "अलर्ट",
    finance: "वित्त",
    marketInsights: "बाजार जानकारी",
    settings: "सेटिंग्स",
    logout: "लॉगआउट",
    offlineBanner: "ऑफलाइन मोड: जहां उपलब्ध है वहां सहेजा हुआ डेटा दिखाया जा रहा है।",
    backToHome: "होम पर वापस",
    welcomeBack: "फिर से स्वागत है",
    continueJourney: "अपनी स्मार्ट खेती यात्रा जारी रखें",
    phoneNumber: "मोबाइल नंबर",
    password: "पासवर्ड",
    forgotPassword: "पासवर्ड भूल गए?",
    signIn: "साइन इन",
    noAccount: "खाता नहीं है?",
    createAccount: "खाता बनाएं",
    getStartedTitle: "शुरू करें",
    joinFarmers: "आज ही हजारों स्मार्ट किसानों से जुड़ें",
    fullName: "पूरा नाम",
    alreadyAccount: "पहले से खाता है?",
    login: "लॉगिन",
    nextGenAssistant: "अगली पीढ़ी का खेती सहायक",
    landingTagline: "एक स्मार्ट खेती साथी जो आपके लिए सोचता है। एआई आधारित फसल सुझाव, रोग पहचान और जलवायु जानकारी।",
    launchDashboard: "डैशबोर्ड खोलें",
    joinCommunity: "समुदाय से जुड़ें",
    smartRecs: "स्मार्ट सुझाव",
    smartRecsDesc: "मिट्टी और जलवायु का एआई विश्लेषण",
    healthGuard: "फसल सुरक्षा",
    healthGuardDesc: "तुरंत फसल रोग पहचान",
    realtime: "रीयल-टाइम",
    realtimeDesc: "लाइव बाजार और मौसम डेटा",
  },
  bn: {
    navHome: "হোম", navFeatures: "বৈশিষ্ট্য", navLogin: "লগইন", navGetStarted: "শুরু করুন",
    dashboardTitle: "ড্যাশবোর্ড", voiceAssistant: "ভয়েস সহায়ক", cropRecommendation: "ফসলের পরামর্শ", diseaseDetection: "রোগ শনাক্তকরণ",
    climateRisk: "জলবায়ু ঝুঁকি", weather: "আবহাওয়া", alerts: "সতর্কতা", finance: "অর্থায়ন",
    marketInsights: "বাজারের তথ্য", settings: "সেটিংস", logout: "লগআউট",
    offlineBanner: "অফলাইন মোড: উপলব্ধ থাকলে সংরক্ষিত তথ্য দেখানো হচ্ছে।", backToHome: "হোমে ফিরে যান",
    welcomeBack: "ফিরে আসার জন্য স্বাগতম", continueJourney: "আপনার স্মার্ট কৃষিযাত্রা চালিয়ে যান",
    phoneNumber: "ফোন নম্বর", password: "পাসওয়ার্ড", forgotPassword: "পাসওয়ার্ড ভুলে গেছেন?",
    signIn: "সাইন ইন", noAccount: "অ্যাকাউন্ট নেই?", createAccount: "অ্যাকাউন্ট তৈরি করুন",
    getStartedTitle: "শুরু করুন", joinFarmers: "আজই হাজারো স্মার্ট কৃষকের সঙ্গে যোগ দিন",
    fullName: "পুরো নাম", alreadyAccount: "আগেই অ্যাকাউন্ট আছে?", login: "লগইন",
    nextGenAssistant: "পরবর্তী প্রজন্মের কৃষি সহায়ক",
    landingTagline: "আপনার জন্য চিন্তা করে এমন স্মার্ট কৃষিসঙ্গী। এআই-চালিত ফসলের পরামর্শ, রোগ শনাক্তকরণ ও জলবায়ু তথ্য।",
    launchDashboard: "ড্যাশবোর্ড খুলুন", joinCommunity: "কমিউনিটিতে যোগ দিন",
    smartRecs: "স্মার্ট পরামর্শ", smartRecsDesc: "মাটি ও জলবায়ুর এআই বিশ্লেষণ",
    healthGuard: "ফসল সুরক্ষা", healthGuardDesc: "তাৎক্ষণিক ফসলের রোগ শনাক্তকরণ",
    realtime: "রিয়েল-টাইম", realtimeDesc: "লাইভ বাজার ও আবহাওয়ার তথ্য",
  },
  gu: {
    navHome: "હોમ", navFeatures: "સુવિધાઓ", navLogin: "લૉગિન", navGetStarted: "શરૂ કરો",
    dashboardTitle: "ડેશબોર્ડ", voiceAssistant: "અવાજ સહાયક", cropRecommendation: "પાકની ભલામણ", diseaseDetection: "રોગની ઓળખ",
    climateRisk: "આબોહવાનું જોખમ", weather: "હવામાન", alerts: "ચેતવણીઓ", finance: "નાણાં",
    marketInsights: "બજારની માહિતી", settings: "સેટિંગ્સ", logout: "લૉગઆઉટ",
    offlineBanner: "ઑફલાઇન મોડ: ઉપલબ્ધ હોય ત્યાં સાચવેલો ડેટા બતાવવામાં આવે છે.", backToHome: "હોમ પર પાછા",
    welcomeBack: "ફરી સ્વાગત છે", continueJourney: "તમારી સ્માર્ટ ખેતીની સફર ચાલુ રાખો",
    phoneNumber: "ફોન નંબર", password: "પાસવર્ડ", forgotPassword: "પાસવર્ડ ભૂલી ગયા?",
    signIn: "સાઇન ઇન", noAccount: "ખાતું નથી?", createAccount: "ખાતું બનાવો",
    getStartedTitle: "શરૂ કરો", joinFarmers: "આજે હજારો સ્માર્ટ ખેડૂતો સાથે જોડાઓ",
    fullName: "પૂરું નામ", alreadyAccount: "પહેલેથી ખાતું છે?", login: "લૉગિન",
    nextGenAssistant: "નવી પેઢીનો ખેતી સહાયક",
    landingTagline: "તમારા માટે વિચારે એવો સ્માર્ટ ખેતી સાથી. એઆઈ આધારિત પાકની ભલામણ, રોગની ઓળખ અને આબોહવાની માહિતી.",
    launchDashboard: "ડેશબોર્ડ ખોલો", joinCommunity: "સમુદાયમાં જોડાઓ",
    smartRecs: "સ્માર્ટ ભલામણો", smartRecsDesc: "માટી અને આબોહવાનું એઆઈ વિશ્લેષણ",
    healthGuard: "પાક સુરક્ષા", healthGuardDesc: "તરત પાકના રોગની ઓળખ",
    realtime: "રીઅલ-ટાઇમ", realtimeDesc: "લાઇવ બજાર અને હવામાનની માહિતી",
  },
  kn: {
    navHome: "ಮುಖಪುಟ", navFeatures: "ವೈಶಿಷ್ಟ್ಯಗಳು", navLogin: "ಲಾಗಿನ್", navGetStarted: "ಪ್ರಾರಂಭಿಸಿ",
    dashboardTitle: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್", voiceAssistant: "ಧ್ವನಿ ಸಹಾಯಕ", cropRecommendation: "ಬೆಳೆ ಶಿಫಾರಸು", diseaseDetection: "ರೋಗ ಪತ್ತೆ",
    climateRisk: "ಹವಾಮಾನ ಅಪಾಯ", weather: "ಹವಾಮಾನ", alerts: "ಎಚ್ಚರಿಕೆಗಳು", finance: "ಹಣಕಾಸು",
    marketInsights: "ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ", settings: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", logout: "ಲಾಗ್‌ಔಟ್",
    offlineBanner: "ಆಫ್‌ಲೈನ್ ಮೋಡ್: ಲಭ್ಯವಿರುವಲ್ಲಿ ಉಳಿಸಿದ ಮಾಹಿತಿಯನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ.", backToHome: "ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ",
    welcomeBack: "ಮರಳಿ ಸ್ವಾಗತ", continueJourney: "ನಿಮ್ಮ ಸ್ಮಾರ್ಟ್ ಕೃಷಿ ಪ್ರಯಾಣವನ್ನು ಮುಂದುವರಿಸಿ",
    phoneNumber: "ಫೋನ್ ಸಂಖ್ಯೆ", password: "ಪಾಸ್‌ವರ್ಡ್", forgotPassword: "ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?",
    signIn: "ಸೈನ್ ಇನ್", noAccount: "ಖಾತೆ ಇಲ್ಲವೇ?", createAccount: "ಖಾತೆ ರಚಿಸಿ",
    getStartedTitle: "ಪ್ರಾರಂಭಿಸಿ", joinFarmers: "ಇಂದೇ ಸಾವಿರಾರು ಸ್ಮಾರ್ಟ್ ರೈತರೊಂದಿಗೆ ಸೇರಿ",
    fullName: "ಪೂರ್ಣ ಹೆಸರು", alreadyAccount: "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?", login: "ಲಾಗಿನ್",
    nextGenAssistant: "ಮುಂದಿನ ತಲೆಮಾರಿನ ಕೃಷಿ ಸಹಾಯಕ",
    landingTagline: "ನಿಮಗಾಗಿ ಯೋಚಿಸುವ ಸ್ಮಾರ್ಟ್ ಕೃಷಿ ಸಂಗಾತಿ. ಎಐ ಆಧಾರಿತ ಬೆಳೆ ಶಿಫಾರಸು, ರೋಗ ಪತ್ತೆ ಮತ್ತು ಹವಾಮಾನ ಮಾಹಿತಿ.",
    launchDashboard: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ", joinCommunity: "ಸಮುದಾಯಕ್ಕೆ ಸೇರಿ",
    smartRecs: "ಸ್ಮಾರ್ಟ್ ಶಿಫಾರಸುಗಳು", smartRecsDesc: "ಮಣ್ಣು ಮತ್ತು ಹವಾಮಾನದ ಎಐ ವಿಶ್ಲೇಷಣೆ",
    healthGuard: "ಬೆಳೆ ರಕ್ಷಣೆ", healthGuardDesc: "ತಕ್ಷಣ ಬೆಳೆ ರೋಗ ಪತ್ತೆ",
    realtime: "ನೈಜ ಸಮಯ", realtimeDesc: "ಲೈವ್ ಮಾರುಕಟ್ಟೆ ಮತ್ತು ಹವಾಮಾನ ಮಾಹಿತಿ",
  },
  ml: {
    navHome: "ഹോം", navFeatures: "സവിശേഷതകൾ", navLogin: "ലോഗിൻ", navGetStarted: "തുടങ്ങുക",
    dashboardTitle: "ഡാഷ്ബോർഡ്", voiceAssistant: "ശബ്ദ സഹായി", cropRecommendation: "വിള ശുപാർശ", diseaseDetection: "രോഗം കണ്ടെത്തൽ",
    climateRisk: "കാലാവസ്ഥാ അപകടസാധ്യത", weather: "കാലാവസ്ഥ", alerts: "അറിയിപ്പുകൾ", finance: "ധനകാര്യം",
    marketInsights: "വിപണി വിവരങ്ങൾ", settings: "ക്രമീകരണങ്ങൾ", logout: "ലോഗ്ഔട്ട്",
    offlineBanner: "ഓഫ്‌ലൈൻ മോഡ്: ലഭ്യമായിടത്ത് സംരക്ഷിച്ച ഡാറ്റ കാണിക്കുന്നു.", backToHome: "ഹോമിലേക്ക് മടങ്ങുക",
    welcomeBack: "തിരികെ സ്വാഗതം", continueJourney: "നിങ്ങളുടെ സ്മാർട്ട് കൃഷിയാത്ര തുടരുക",
    phoneNumber: "ഫോൺ നമ്പർ", password: "പാസ്‌വേഡ്", forgotPassword: "പാസ്‌വേഡ് മറന്നോ?",
    signIn: "സൈൻ ഇൻ", noAccount: "അക്കൗണ്ട് ഇല്ലേ?", createAccount: "അക്കൗണ്ട് സൃഷ്ടിക്കുക",
    getStartedTitle: "തുടങ്ങുക", joinFarmers: "ഇന്ന് ആയിരക്കണക്കിന് സ്മാർട്ട് കർഷകരോടൊപ്പം ചേരൂ",
    fullName: "പൂർണ്ണ നാമം", alreadyAccount: "ഇതിനകം അക്കൗണ്ട് ഉണ്ടോ?", login: "ലോഗിൻ",
    nextGenAssistant: "പുതുതലമുറ കൃഷി സഹായി",
    landingTagline: "നിങ്ങൾക്കായി ചിന്തിക്കുന്ന സ്മാർട്ട് കൃഷി കൂട്ടുകാരൻ. എഐ അധിഷ്ഠിത വിള ശുപാർശകൾ, രോഗനിർണയം, കാലാവസ്ഥാ വിവരങ്ങൾ.",
    launchDashboard: "ഡാഷ്ബോർഡ് തുറക്കുക", joinCommunity: "കമ്മ്യൂണിറ്റിയിൽ ചേരുക",
    smartRecs: "സ്മാർട്ട് ശുപാർശകൾ", smartRecsDesc: "മണ്ണിന്റെയും കാലാവസ്ഥയുടെയും എഐ വിശകലനം",
    healthGuard: "വിള സംരക്ഷണം", healthGuardDesc: "വിളരോഗം ഉടൻ കണ്ടെത്തുക",
    realtime: "തത്സമയം", realtimeDesc: "തത്സമയ വിപണി, കാലാവസ്ഥാ വിവരങ്ങൾ",
  },
  mr: {
    navHome: "मुख्यपृष्ठ", navFeatures: "वैशिष्ट्ये", navLogin: "लॉगिन", navGetStarted: "सुरू करा",
    dashboardTitle: "डॅशबोर्ड", voiceAssistant: "आवाज सहाय्यक", cropRecommendation: "पीक शिफारस", diseaseDetection: "रोग ओळख",
    climateRisk: "हवामानाचा धोका", weather: "हवामान", alerts: "सूचना", finance: "वित्त",
    marketInsights: "बाजार माहिती", settings: "सेटिंग्ज", logout: "लॉगआउट",
    offlineBanner: "ऑफलाइन मोड: उपलब्ध असल्यास जतन केलेला डेटा दाखवला जात आहे.", backToHome: "मुख्यपृष्ठावर परत",
    welcomeBack: "पुन्हा स्वागत आहे", continueJourney: "तुमचा स्मार्ट शेती प्रवास सुरू ठेवा",
    phoneNumber: "फोन नंबर", password: "पासवर्ड", forgotPassword: "पासवर्ड विसरलात?",
    signIn: "साइन इन", noAccount: "खाते नाही?", createAccount: "खाते तयार करा",
    getStartedTitle: "सुरू करा", joinFarmers: "आजच हजारो स्मार्ट शेतकऱ्यांमध्ये सामील व्हा",
    fullName: "पूर्ण नाव", alreadyAccount: "आधीच खाते आहे?", login: "लॉगिन",
    nextGenAssistant: "नव्या पिढीचा शेती सहाय्यक",
    landingTagline: "तुमच्यासाठी विचार करणारा स्मार्ट शेती साथीदार. एआय-आधारित पीक शिफारसी, रोग ओळख आणि हवामान माहिती.",
    launchDashboard: "डॅशबोर्ड उघडा", joinCommunity: "समुदायात सामील व्हा",
    smartRecs: "स्मार्ट शिफारसी", smartRecsDesc: "माती आणि हवामानाचे एआय विश्लेषण",
    healthGuard: "पीक संरक्षण", healthGuardDesc: "त्वरित पीक रोग ओळख",
    realtime: "रिअल-टाइम", realtimeDesc: "थेट बाजार आणि हवामान माहिती",
  },
  or: {
    navHome: "ମୂଳପୃଷ୍ଠା", navFeatures: "ବୈଶିଷ୍ଟ୍ୟ", navLogin: "ଲଗଇନ୍", navGetStarted: "ଆରମ୍ଭ କରନ୍ତୁ",
    dashboardTitle: "ଡ୍ୟାସବୋର୍ଡ", voiceAssistant: "ଭଏସ୍ ସହାୟକ", cropRecommendation: "ଫସଲ ପରାମର୍ଶ", diseaseDetection: "ରୋଗ ଚିହ୍ନଟ",
    climateRisk: "ଜଳବାୟୁ ବିପଦ", weather: "ପାଣିପାଗ", alerts: "ସତର୍କତା", finance: "ଆର୍ଥିକ",
    marketInsights: "ବଜାର ସୂଚନା", settings: "ସେଟିଂସ୍", logout: "ଲଗଆଉଟ୍",
    offlineBanner: "ଅଫଲାଇନ୍ ମୋଡ୍: ଉପଲବ୍ଧ ଥିବା ସଞ୍ଚିତ ତଥ୍ୟ ଦେଖାଯାଉଛି।", backToHome: "ମୂଳପୃଷ୍ଠାକୁ ଫେରନ୍ତୁ",
    welcomeBack: "ପୁଣି ସ୍ୱାଗତ", continueJourney: "ଆପଣଙ୍କ ସ୍ମାର୍ଟ କୃଷି ଯାତ୍ରା ଜାରି ରଖନ୍ତୁ",
    phoneNumber: "ଫୋନ୍ ନମ୍ବର", password: "ପାସୱାର୍ଡ", forgotPassword: "ପାସୱାର୍ଡ ଭୁଲିଗଲେ?",
    signIn: "ସାଇନ୍ ଇନ୍", noAccount: "ଖାତା ନାହିଁ?", createAccount: "ଖାତା ତିଆରି କରନ୍ତୁ",
    getStartedTitle: "ଆରମ୍ଭ କରନ୍ତୁ", joinFarmers: "ଆଜି ହଜାର ହଜାର ସ୍ମାର୍ଟ କୃଷକଙ୍କ ସହ ଯୋଗ ଦିଅନ୍ତୁ",
    fullName: "ପୂରା ନାମ", alreadyAccount: "ପୂର୍ବରୁ ଖାତା ଅଛି?", login: "ଲଗଇନ୍",
    nextGenAssistant: "ନୂତନ ପିଢ଼ିର କୃଷି ସହାୟକ",
    landingTagline: "ଆପଣଙ୍କ ପାଇଁ ଚିନ୍ତା କରୁଥିବା ସ୍ମାର୍ଟ କୃଷି ସାଥୀ। ଏଆଇ ଆଧାରିତ ଫସଲ ପରାମର୍ଶ, ରୋଗ ଚିହ୍ନଟ ଓ ଜଳବାୟୁ ସୂଚନା।",
    launchDashboard: "ଡ୍ୟାସବୋର୍ଡ ଖୋଲନ୍ତୁ", joinCommunity: "ସମୁଦାୟରେ ଯୋଗ ଦିଅନ୍ତୁ",
    smartRecs: "ସ୍ମାର୍ଟ ପରାମର୍ଶ", smartRecsDesc: "ମାଟି ଓ ଜଳବାୟୁର ଏଆଇ ବିଶ୍ଳେଷଣ",
    healthGuard: "ଫସଲ ସୁରକ୍ଷା", healthGuardDesc: "ତୁରନ୍ତ ଫସଲ ରୋଗ ଚିହ୍ନଟ",
    realtime: "ରିଅଲ୍-ଟାଇମ୍", realtimeDesc: "ସଜୀବ ବଜାର ଓ ପାଣିପାଗ ସୂଚନା",
  },
  pa: {
    navHome: "ਮੁੱਖ ਪੰਨਾ", navFeatures: "ਖਾਸੀਅਤਾਂ", navLogin: "ਲਾਗਇਨ", navGetStarted: "ਸ਼ੁਰੂ ਕਰੋ",
    dashboardTitle: "ਡੈਸ਼ਬੋਰਡ", voiceAssistant: "ਆਵਾਜ਼ ਸਹਾਇਕ", cropRecommendation: "ਫ਼ਸਲ ਦੀ ਸਿਫ਼ਾਰਸ਼", diseaseDetection: "ਬਿਮਾਰੀ ਦੀ ਪਛਾਣ",
    climateRisk: "ਜਲਵਾਯੂ ਖ਼ਤਰਾ", weather: "ਮੌਸਮ", alerts: "ਚੇਤਾਵਨੀਆਂ", finance: "ਵਿੱਤ",
    marketInsights: "ਮੰਡੀ ਦੀ ਜਾਣਕਾਰੀ", settings: "ਸੈਟਿੰਗਾਂ", logout: "ਲਾਗਆਉਟ",
    offlineBanner: "ਔਫਲਾਈਨ ਮੋਡ: ਉਪਲਬਧ ਹੋਣ 'ਤੇ ਸੰਭਾਲਿਆ ਡਾਟਾ ਦਿਖਾਇਆ ਜਾ ਰਿਹਾ ਹੈ।", backToHome: "ਮੁੱਖ ਪੰਨੇ 'ਤੇ ਵਾਪਸ",
    welcomeBack: "ਵਾਪਸੀ 'ਤੇ ਸੁਆਗਤ ਹੈ", continueJourney: "ਆਪਣੀ ਸਮਾਰਟ ਖੇਤੀ ਦੀ ਯਾਤਰਾ ਜਾਰੀ ਰੱਖੋ",
    phoneNumber: "ਫ਼ੋਨ ਨੰਬਰ", password: "ਪਾਸਵਰਡ", forgotPassword: "ਪਾਸਵਰਡ ਭੁੱਲ ਗਏ?",
    signIn: "ਸਾਈਨ ਇਨ", noAccount: "ਖਾਤਾ ਨਹੀਂ ਹੈ?", createAccount: "ਖਾਤਾ ਬਣਾਓ",
    getStartedTitle: "ਸ਼ੁਰੂ ਕਰੋ", joinFarmers: "ਅੱਜ ਹੀ ਹਜ਼ਾਰਾਂ ਸਮਾਰਟ ਕਿਸਾਨਾਂ ਨਾਲ ਜੁੜੋ",
    fullName: "ਪੂਰਾ ਨਾਮ", alreadyAccount: "ਪਹਿਲਾਂ ਹੀ ਖਾਤਾ ਹੈ?", login: "ਲਾਗਇਨ",
    nextGenAssistant: "ਨਵੀਂ ਪੀੜ੍ਹੀ ਦਾ ਖੇਤੀ ਸਹਾਇਕ",
    landingTagline: "ਤੁਹਾਡੇ ਲਈ ਸੋਚਣ ਵਾਲਾ ਸਮਾਰਟ ਖੇਤੀ ਸਾਥੀ। ਏਆਈ-ਅਧਾਰਿਤ ਫ਼ਸਲ ਸਿਫ਼ਾਰਸ਼ਾਂ, ਬਿਮਾਰੀ ਦੀ ਪਛਾਣ ਅਤੇ ਜਲਵਾਯੂ ਜਾਣਕਾਰੀ।",
    launchDashboard: "ਡੈਸ਼ਬੋਰਡ ਖੋਲ੍ਹੋ", joinCommunity: "ਭਾਈਚਾਰੇ ਨਾਲ ਜੁੜੋ",
    smartRecs: "ਸਮਾਰਟ ਸਿਫ਼ਾਰਸ਼ਾਂ", smartRecsDesc: "ਮਿੱਟੀ ਅਤੇ ਜਲਵਾਯੂ ਦਾ ਏਆਈ ਵਿਸ਼ਲੇਸ਼ਣ",
    healthGuard: "ਫ਼ਸਲ ਦੀ ਸੁਰੱਖਿਆ", healthGuardDesc: "ਤੁਰੰਤ ਫ਼ਸਲ ਦੀ ਬਿਮਾਰੀ ਦੀ ਪਛਾਣ",
    realtime: "ਰੀਅਲ-ਟਾਈਮ", realtimeDesc: "ਲਾਈਵ ਮੰਡੀ ਅਤੇ ਮੌਸਮ ਦੀ ਜਾਣਕਾਰੀ",
  },
  ta: {
    navHome: "முகப்பு", navFeatures: "அம்சங்கள்", navLogin: "உள்நுழை", navGetStarted: "தொடங்குங்கள்",
    dashboardTitle: "டாஷ்போர்டு", voiceAssistant: "குரல் உதவியாளர்", cropRecommendation: "பயிர் பரிந்துரை", diseaseDetection: "நோய் கண்டறிதல்",
    climateRisk: "காலநிலை அபாயம்", weather: "வானிலை", alerts: "எச்சரிக்கைகள்", finance: "நிதி",
    marketInsights: "சந்தை தகவல்", settings: "அமைப்புகள்", logout: "வெளியேறு",
    offlineBanner: "ஆஃப்லைன் பயன்முறை: கிடைக்கும் இடங்களில் சேமித்த தரவு காட்டப்படுகிறது.", backToHome: "முகப்புக்குத் திரும்பு",
    welcomeBack: "மீண்டும் வருக", continueJourney: "உங்கள் ஸ்மார்ட் விவசாயப் பயணத்தைத் தொடருங்கள்",
    phoneNumber: "தொலைபேசி எண்", password: "கடவுச்சொல்", forgotPassword: "கடவுச்சொல் மறந்துவிட்டதா?",
    signIn: "உள்நுழை", noAccount: "கணக்கு இல்லையா?", createAccount: "கணக்கை உருவாக்கு",
    getStartedTitle: "தொடங்குங்கள்", joinFarmers: "இன்றே ஆயிரக்கணக்கான ஸ்மார்ட் விவசாயிகளுடன் சேருங்கள்",
    fullName: "முழுப் பெயர்", alreadyAccount: "ஏற்கனவே கணக்கு உள்ளதா?", login: "உள்நுழை",
    nextGenAssistant: "அடுத்த தலைமுறை விவசாய உதவியாளர்",
    landingTagline: "உங்களுக்காகச் சிந்திக்கும் ஸ்மார்ட் விவசாயத் துணை. ஏஐ பயிர் பரிந்துரைகள், நோய் கண்டறிதல் மற்றும் காலநிலைத் தகவல்கள்.",
    launchDashboard: "டாஷ்போர்டைத் திற", joinCommunity: "சமூகத்தில் சேருங்கள்",
    smartRecs: "ஸ்மார்ட் பரிந்துரைகள்", smartRecsDesc: "மண் மற்றும் காலநிலையின் ஏஐ பகுப்பாய்வு",
    healthGuard: "பயிர் பாதுகாப்பு", healthGuardDesc: "உடனடி பயிர் நோய் கண்டறிதல்",
    realtime: "நிகழ்நேரம்", realtimeDesc: "நேரடி சந்தை மற்றும் வானிலைத் தகவல்",
  },
  te: {
    navHome: "హోమ్", navFeatures: "ఫీచర్లు", navLogin: "లాగిన్", navGetStarted: "ప్రారంభించండి",
    dashboardTitle: "డాష్‌బోర్డ్", voiceAssistant: "వాయిస్ సహాయకుడు", cropRecommendation: "పంట సిఫార్సు", diseaseDetection: "వ్యాధి గుర్తింపు",
    climateRisk: "వాతావరణ ప్రమాదం", weather: "వాతావరణం", alerts: "హెచ్చరికలు", finance: "ఆర్థికం",
    marketInsights: "మార్కెట్ సమాచారం", settings: "సెట్టింగ్‌లు", logout: "లాగ్అవుట్",
    offlineBanner: "ఆఫ్‌లైన్ మోడ్: అందుబాటులో ఉన్నప్పుడు సేవ్ చేసిన డేటా చూపబడుతుంది.", backToHome: "హోమ్‌కు తిరిగి వెళ్ళండి",
    welcomeBack: "తిరిగి స్వాగతం", continueJourney: "మీ స్మార్ట్ వ్యవసాయ ప్రయాణాన్ని కొనసాగించండి",
    phoneNumber: "ఫోన్ నంబర్", password: "పాస్‌వర్డ్", forgotPassword: "పాస్‌వర్డ్ మర్చిపోయారా?",
    signIn: "సైన్ ఇన్", noAccount: "ఖాతా లేదా?", createAccount: "ఖాతా సృష్టించండి",
    getStartedTitle: "ప్రారంభించండి", joinFarmers: "ఈరోజే వేలాది స్మార్ట్ రైతులతో చేరండి",
    fullName: "పూర్తి పేరు", alreadyAccount: "ఇప్పటికే ఖాతా ఉందా?", login: "లాగిన్",
    nextGenAssistant: "తరువాతి తరం వ్యవసాయ సహాయకుడు",
    landingTagline: "మీ కోసం ఆలోచించే స్మార్ట్ వ్యవసాయ సహచరుడు. ఏఐ పంట సిఫార్సులు, వ్యాధి గుర్తింపు మరియు వాతావరణ సమాచారం.",
    launchDashboard: "డాష్‌బోర్డ్ తెరవండి", joinCommunity: "సమాజంలో చేరండి",
    smartRecs: "స్మార్ట్ సిఫార్సులు", smartRecsDesc: "నేల మరియు వాతావరణంపై ఏఐ విశ్లేషణ",
    healthGuard: "పంట రక్షణ", healthGuardDesc: "తక్షణ పంట వ్యాధి గుర్తింపు",
    realtime: "రియల్ టైమ్", realtimeDesc: "లైవ్ మార్కెట్ మరియు వాతావరణ సమాచారం",
  },
  ur: {
    navHome: "صفحہ اول", navFeatures: "خصوصیات", navLogin: "لاگ اِن", navGetStarted: "شروع کریں",
    dashboardTitle: "ڈیش بورڈ", voiceAssistant: "آواز معاون", cropRecommendation: "فصل کی سفارش", diseaseDetection: "بیماری کی شناخت",
    climateRisk: "آب و ہوا کا خطرہ", weather: "موسم", alerts: "انتباہات", finance: "مالیات",
    marketInsights: "منڈی کی معلومات", settings: "ترتیبات", logout: "لاگ آؤٹ",
    offlineBanner: "آف لائن موڈ: دستیاب ہونے پر محفوظ شدہ ڈیٹا دکھایا جا رہا ہے۔", backToHome: "صفحہ اول پر واپس",
    welcomeBack: "واپسی پر خوش آمدید", continueJourney: "اپنا اسمارٹ کاشتکاری کا سفر جاری رکھیں",
    phoneNumber: "فون نمبر", password: "پاس ورڈ", forgotPassword: "پاس ورڈ بھول گئے؟",
    signIn: "سائن اِن", noAccount: "اکاؤنٹ نہیں ہے؟", createAccount: "اکاؤنٹ بنائیں",
    getStartedTitle: "شروع کریں", joinFarmers: "آج ہی ہزاروں اسمارٹ کسانوں کے ساتھ شامل ہوں",
    fullName: "پورا نام", alreadyAccount: "پہلے سے اکاؤنٹ ہے؟", login: "لاگ اِن",
    nextGenAssistant: "نئی نسل کا زرعی معاون",
    landingTagline: "آپ کے لیے سوچنے والا اسمارٹ زرعی ساتھی۔ اے آئی سے فصل کی سفارشات، بیماری کی شناخت اور موسمیاتی معلومات۔",
    launchDashboard: "ڈیش بورڈ کھولیں", joinCommunity: "کمیونٹی میں شامل ہوں",
    smartRecs: "اسمارٹ سفارشات", smartRecsDesc: "مٹی اور آب و ہوا کا اے آئی تجزیہ",
    healthGuard: "فصل کا تحفظ", healthGuardDesc: "فصل کی بیماری کی فوری شناخت",
    realtime: "براہِ راست", realtimeDesc: "لائیو منڈی اور موسم کی معلومات",
  },
};

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    if (typeof window === "undefined") {
      return "en";
    }
    const storedLanguage = localStorage.getItem(STORAGE_KEYS.language);
    return APP_LANGUAGES.some(({ code }) => code === storedLanguage) ? storedLanguage : "en";
  });

  useEffect(() => {
    function handleStorage(event) {
      if (event.key === STORAGE_KEYS.language && APP_LANGUAGES.some(({ code }) => code === event.newValue)) {
        setLanguage(event.newValue);
      }
    }

    function handleLocalChange(event) {
      if (APP_LANGUAGES.some(({ code }) => code === event.detail)) {
        setLanguage(event.detail);
      }
    }

    window.addEventListener("storage", handleStorage);
    window.addEventListener("kb:language-change", handleLocalChange);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("kb:language-change", handleLocalChange);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo(() => {
    const dict = translations[language] || translations.en;
    return {
      language,
      setLanguage,
      t: (key, fallback = "") => dict[key] || translations.en[key] || fallback || key,
    };
  }, [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }
  return context;
}
