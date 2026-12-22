import type { NpcProfile } from './contract.ts'

/** A small hash, so the same person does not answer everything the same way. */
const pick = <T>(xs: readonly T[], seed: string) => { let h = 7; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; return xs[h % xs.length] }

/** What a story is about decides how people twist it and what they shout when they hear it. */
const TOPICS: [topic: RegExp, twists: string[], replies: string[]][] = [
  [/crocodile|otter|snake|python|lizard|monkey|animal|shark|lion|tiger|boar/i, ['it is three metres long', 'my cousin saw it from the boardwalk', 'the rangers are bringing a big net', 'it already ate one slipper', 'there are two of them now'], ['I was going to jog there this evening!', 'Alamak, my kids play there!', 'Real one? How big?']],
  [/mrt|train|bus|station/i, ['for the whole weekend', 'last train is at three o’clock', 'my colleague got the email', 'no replacement bus also', 'even the staff are walking home'], ['Then how am I going home?', 'Again? I better leave now.', 'Wah, taxi will be so expensive.']],
  [/rice|kopi|food|noodle|prata|laksa|durian|satay|bubble tea|chicken|toast|cake|free/i, ['first hundred people only', 'the queue reached the bus stop already', 'must bring your own container', 'I heard they are running out', 'my aunt took ten packets'], ['Where? I go and queue now!', 'Serious? I haven’t had lunch.', 'Quick, help me chope a place!']],
  [/exam|school|homework|psle|teacher|class|holiday/i, ['the whole level, not just one class', 'the teachers are celebrating also', 'they will announce it at assembly', 'my cousin’s school has it too'], ['Wait till the whole class hears this!', 'Then why did I study last night?', 'Better ask the school first... never mind, I tell everybody.']],
  [/sale|discount|money|price|gst|coin|gold|rich|lottery|toto/i, ['only until six o’clock', 'cash only, they said', 'my neighbour carried home three bags', 'members get double'], ['I go and tell my wife now.', 'How much? Say again, how much?', 'Wah, and I just paid full price!']],
  [/fire|flood|storm|rain|snow|haze|blackout|power|water/i, ['starting from tonight', 'better stock up now', 'my block already kena', 'they are giving out torchlights'], ['My laundry is still outside!', 'I better go home and check.', 'Aiyoh, everybody be careful.']],
]
const ANY = { twists: ['since this morning', 'even the hawkers are talking about it', 'they don’t want us to know yet', 'my neighbour saw it with his own eyes', 'it will be in the news tonight'], replies: ['Really ah? I must tell my sister.', 'Wah, I knew something was going on!', 'Serious? Who else knows?', 'I had a feeling about this.'] }
const topic = (text: string) => { const t = TOPICS.find(([k]) => k.test(text)); return t ? { twists: t[1], replies: t[2] } : ANY }

const proper = /^(I\b|I'|Mr|Mrs|Mdm|Jurong|Boon|Lakeside|Chinese|MRT|PSLE|GST|Singapore|Uncle|Auntie|[A-Z]{2})/
const lower = (s: string) => (proper.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))
/** One retelling: the same story, one new detail, said the way people say it. Always under 90 characters. */
export function twist(original: string, seed: string, n: number) {
  const base = original.replace(/[.!?]+$/, ''), { twists } = topic(original), detail = twists[(n + seed.length) % twists.length]
  let open = pick(['Eh, you heard?', 'My friend said', 'I tell you ah,', 'Confirm one,'], seed + n)
  if (open.length + base.length + detail.length > 85) open = 'Eh,'
  // Too long still: drop whole words from the end of the story, never half of one.
  const room = 85 - open.length - detail.length, core = base.length > room ? base.slice(0, room + 1).replace(/\s+\S*$/, '').replace(/\s+(at|in|on|the|a|an|to|of|for|and|is|are|with|from)$/i, '') : base
  return `${open} ${open.endsWith('?') ? core : lower(core)}, ${detail}!`
}
export const surprise = (original: string, seed: string) => pick(topic(original).replies, seed + original)

const LEAD = /^(?:(?:eh+|hey|hi|hello|psst|wah|oi|bro|sis|uncle|auntie|ok(?:ay)?|so)[\s,!.]+)*(?:(?:did you|do you|you)\s+(?:hear|heard|know|knew)\s*(?:that|about|or not|ah)?[\s,?!.:]*|(?:i|my \w+)\s+(?:heard|hear|saw|think|read|told me|said|says)\s+(?:that\s+)?)?/i
const NOT_NEWS = /^(?:the\s+)?(?:news|anything|something|what|who|me|him|her|it|gossip|latest|any)\b/i
/** The story inside a sentence: "Eh, did you know that the mall is closing?" is about the mall closing. Empty when there is none. */
export function rumour(text: string) {
  const t = text.trim().replace(/\s+/g, ' '), lead = t.match(LEAD)?.[0] ?? '', body = t.slice(lead.length).trim(), told = /\b(hear|heard|know|saw|said|says|told|read|think)\b/i.test(lead)
  if (body.split(' ').length < 3 || (told && NOT_NEWS.test(body))) return ''
  if (!told && (/\?\s*$/.test(t) || /^(what|who|whom|whose|why|how|where|when|which|is|are|am|was|were|do|does|did|can|could|will|would|should|have|has|got|any|tell|say|ask|give|show|help|let|please|go|come|stop|look|wait)\b/i.test(body))) return ''
  // Talk about the two of us is conversation, not gossip.
  if (/^(i|i'm|im|i've|ive|i'll|we|you|you're|youre|ur|your|my name|my favou?rite|nice|good|great|thanks?|thank|sorry|bye|see you|happy|merry|yes|yeah|no|nah|nope|lol|haha\w*|wow|cool|love|same|just|not|never mind|nothing)\b/i.test(body)) return ''
  return body.replace(/\s*\?+$/, '').replace(/^./, (c) => c.toUpperCase())
}

export interface Mind { you: string; trust: number; now: string; place: string; town: string; night: boolean }
/** An answer to ordinary talk, without any AI. Null when nothing fits, so the caller can fall back. */
export function smalltalk(p: NpcProfile, text: string, m: Mind): string {
  const q = text.toLowerCase().replace(/[’`]/g, "'"), say = (...xs: string[]) => pick(xs, p.id + q), kid = p.age < 13, teen = p.age < 23, old = p.age > 55, cold = m.trust < 35
  if (/\b(stupid|idiot|dumb|ugly|shut up|hate you|noob|loser|annoying)\b/.test(q)) return say('Wah, so rude. I didn’t do anything to you.', 'Eh, your mother never teach you manners ah?', 'Say that again and I tell Mr Raj.')
  if (/how (are|r) (you|u)|how's (it|life|your)|how you|you okay|u ok|are you ok|what's wrong|how do you feel|problem|stress|how was your/.test(q)) return `${m.now}. ${say('And you?', 'How about you?', 'You leh?')}`
  if (/who (are|r) (you|u)|your name|what do you do|your job|do you work|where do you work/.test(q)) return `I'm ${p.name}. ${kid ? `I'm ${p.age}! And you're ${m.you}, right?` : `${p.job}, ${p.age} years old and still going.`}`
  if (/how old|your age/.test(q)) return kid ? `I'm ${p.age}. Almost ${p.age + 1}!` : old ? `${p.age} already. But my heart is twenty-one.` : `${p.age}. Why, I look older ah?`
  if (/where (do )?(you|u) (live|stay)|which town|where are (you|we)|where is this/.test(q)) return `This is ${m.town}. I'm always around ${m.place}.`
  if (/what are you doing|what (you|u) doing|busy/.test(q)) return say(`Just hanging around ${m.place}. ${m.now}.`, `Nothing much. ${m.now}.`)
  if (/favou?rite|do you like/.test(q)) return /food|eat|drink/.test(q) ? kid ? 'Chicken nuggets! Only chicken nuggets!' : say('Chicken rice. Always chicken rice.', 'Laksa, extra cockles. Don’t fight me on this.', 'Prata with fish curry. Crispy, not soft.') : `Hmm, my favourite is ${m.place}. I can stay there whole day.`
  if (/what do you think|do you think|your opinion/.test(q)) return say('Me? I think it’s not bad, actually.', 'I like it. But don’t quote me ah.', 'Aiyah, last time was better. Everything last time was better.')
  if (/\b(eat|eaten|makan|hungry|lunch|dinner|breakfast|food)\b/.test(q)) return kid ? say('I want ice cream. Can you buy for me?', 'Chicken nuggets! Only chicken nuggets!') : say('Not yet lah. The kopitiam queue is too long.', 'Chicken rice. Always chicken rice. You eaten already?', 'I had prata this morning. I regret nothing.')
  if (/\b(weather|hot|rain|raining|sunny)\b/.test(q)) return m.night ? 'At least the night is cooler. In the day I am melting.' : say('So hot! I walk ten steps, I need to shower again.', 'Hot now, rain later. Singapore, what do you expect?')
  if (/\bjoke|funny|laugh\b/.test(q)) return say('Why did the chicken cross the road? To become chicken rice.', 'My friend said he is on a seafood diet. He sees food, he eats it.', 'What do you call a sleeping bus? Bus stop.')
  if (/love you|marry|handsome|pretty|beautiful|cute|nice (shirt|hair|dress|outfit)|cool|best/.test(q)) return kid ? 'Eww! ...Thank you.' : say('Aiyo, so sweet. What do you want from me?', 'Thank you ah. You made my day.', 'Don’t say like that, I shy.')
  if (/\bthank|thx|terima kasih|xie xie\b/.test(q)) return say('No problem lah.', 'Small matter!', 'Welcome, welcome.')
  if (/\bsorry|my bad\b/.test(q)) return cold ? 'Hmph. We see how.' : say('It’s okay, I forgot about it already.', 'Never mind lah.')
  if (/\b(bye|goodbye|good night|goodnight|see you|see ya|gtg|ciao)\b/.test(q)) return say('Okay, go safely ah.', 'Bye bye! Look left and right when you cross.', 'See you around!')
  if (/quest|help|what should i do|what to do|bored/.test(q)) return say('Look for people with a yellow mark over their head. They always need something.', 'Bored? Take the MRT, go Chinese Garden. Very nice now.', p.id === 'uncle-lim' ? 'You want a job? Come back to my stall, I always need help.' : 'Go and talk to Uncle Lim. He always has a job for young people.')
  if (/^(yes|yeah|ya|yup|ok|okay|sure|alright|can)\b/.test(q)) return say('Good, good.', 'Okay, settle then.', 'Can.')
  if (/^(no|nope|nah|cannot|never)\b/.test(q)) return say('No? Okay lah.', 'Fine, fine. Just asking.', 'Suit yourself.')
  if (/\b(hi+|hello+|hey+|yo|sup|good (morning|afternoon|evening)|helo|hai|morning)\b/.test(q)) return cold ? say('Oh. It’s you.', 'Hi. What did you do this time?') : kid ? say(`Hi ${m.you}! Want to play?`, `Hello ${m.you}! Look, I can jump!`) : teen ? say(`Yo ${m.you}. What’s up?`, `Hey ${m.you}! You free today?`) : old ? say(`Hello, hello ${m.you}. Eaten already?`, `Ah, ${m.you}! Come, come. How are you?`) : say(`Hi ${m.you}! How’s your day?`, `Hey ${m.you}. Nice to see you.`)
  if (/\?\s*$|^(what|who|why|how|where|when|which|is|are|do|does|did|can|will|should)\b/.test(q)) return say('That one I don’t know, sorry ah.', kid ? 'I don’t know. I’m only a kid!' : 'Good question. I also want to know.', p.id === 'auntie-mei' ? 'Even I don’t know that, and I know everything.' : 'Not sure leh. Ask Auntie Mei, she knows everything.')
  if (/^(i|i'm|im|my|we)\b/.test(q)) return say('Oh, really? Tell me more.', 'Wah, nice. Since when?', 'Is it? Good for you lah.')
  if (!/[aeiouy]/.test(q) || (/^\S+$/.test(q) && !/^(ha|he|lo|wow|cool|nice)/.test(q))) return say('Sorry, what was that?', 'Hah? Say again?')
  return say('Haha, okay.', 'Is it?', 'Hmm? Tell me more.', 'You very funny, you know.')
}
