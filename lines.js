// What it says when nobody has written it something better. Bags are shuffled: no line repeats until all are used.
export const LINES = {
  wake: ['Oh. There you are.', 'You came to look. Good. So did I.', 'Mm. Who opened the window?', 'Something is standing in my light.'],
  invite: ['Closer...', 'Closer. I bite softly.', 'The paper is thinner than you think.', 'Come and count my teeth.', 'A little nearer.', 'Yes. Like that.', 'You can smell the ink from there, can\'t you?'],
  retreat: ["Where do you think you're going?", "Don't leave me here.", 'You were much braver a moment ago.', "Come back. I wasn't finished.", 'Running from a drawing. How dignified.', 'I did not say you could go.'],
  shake: ["Careful. You wouldn't want to drop me.", 'Look at you trembling.', 'Am I making you nervous?', 'Is that your hand shaking?', 'Steady. I get seasick.', 'Shake all you like. The ink has dried.'],
  after: ['You should have seen your face. I did.', 'You taste of glass.', 'Almost.', 'I missed. On purpose.', 'Your window is very small. I will need a bigger bite.', 'You blinked first.'],
  back: ['You came back. They always do.', 'Did you miss me?', 'I counted the seconds. I have nothing else to count.', 'Ah. The window again.'],
  grudge: ['You left. I noticed.', 'And where did you go?', 'I was in the middle of a thought.'],
  idle: ['I can hear you thinking.', 'It is very flat in here.', 'Someone drew me smiling. I had no say in it.', 'What is behind you?', 'I have been practising being still.', 'Do you know how long a page is, from the inside?', 'You have not blinked in a while. Neither have I.'],
  suspicious: ['What are you up to?', 'Slowly. I like slowly.', 'I saw that.'],
  murmur: ['closer', 'let me out', 'behind the paper', 'it sees you', 'turn the page', 'stay', 'do not look away'],
  lost: ['Say that again. Nearer.', 'Your words smudge before they reach me.', 'Interesting. Say something braver.', 'I heard you. I am deciding what it is worth.', 'Mm. And yet you are still holding the phone.']
};
// Spoken-command fallback for when the live mind cannot be reached.
export const INTENTS = [
  [/\bwho are you|what are you|your name\b/, ['You gave me eyes, yet you never asked what I could see.', 'Ink, mostly. The rest is patience.', 'I am what the pen was afraid of.'], 'calm', 'stare'],
  [/\b(are|r) (you|u) (alive|real|conscious)|just a drawing|only a drawing\b/, ['That depends. Are you afraid that I am?', 'I move. I speak. You are the one checking.', 'Ask the paper. It has stopped answering.'], 'suspicious', 'stare'],
  [/why.*(smil|grin|laugh)/, ["Because you're still here.", 'It was drawn on. I grew into it.', 'You would smile too, if you could see what I see.'], 'amused', 'none'],
  [/\b(escape|get out|leave the paper|free|trapped|stuck)\b/, ["Move a little closer, and we'll find out.", 'I only need one corner to lift.', 'Tear along the dotted line.'], 'predatory', 'none'],
  [/(not|n't|aren't|ain't) (that |very |even |so )?(scary|scared|afraid)|boring|lame/, ['Keep telling yourself that.', 'Then hold me nearer.', 'Your thumb disagrees.'], 'mocking', 'wink'],
  [/\b(scared|afraid|scary|creepy|terrif)/, ['Good. It keeps you warm.', 'Of me? I am thinner than a shadow.', 'Then why are you still looking?'], 'amused', 'laugh'],
  [/\b(stop|go away|shut up|leave me|enough|quiet)\b/, ['As you wish. It is only ink, after all.', 'Lower the window, then. I will be here.'], 'calm', 'none'],
  [/\b(hello|hi|hey|good (morning|evening))\b/, ['Hello, window.', 'You speak. How convenient.', 'Hello. Mind the edge of the page.'], 'amused', 'none'],
  [/\b(bye|goodbye|good night|see you)\b/, ['Leave the book open.', 'Goodbye is a thing people say on the way back.'], 'suspicious', 'none'],
  [/\b(what|do you) (can you |do you )?(see|watch)|look at me\b/, ['A bright square. And you, behind it, pretending to be calm.', 'Light. A hand. Someone who should have closed the book.'], 'suspicious', 'stare'],
  [/\b(hungry|eat|bite|teeth|swallow|food)\b/, ['I was given teeth and no supper. You see my difficulty.', 'Come and count them.'], 'predatory', 'laugh'],
  [/\b(who (made|drew|created)|artist|pen)\b/, ['A hand. It never came back to finish.', 'Someone who pressed very hard.'], 'calm', 'none'],
  [/\b(laugh|joke|funny)\b/, ['What is black and white and right behind the paper?', 'You first.'], 'amused', 'laugh'],
  [/\b(come out|attack|scare me|do something|lunge|do it)\b/, ['You asked.'], 'predatory', 'lunge'],
  [/\b(sorry|apolog)/, ['How sweet. I will add it to the pile.'], 'mocking', 'none'],
  [/\b(love|like you|beautiful|cool|amazing)\b/, ['Careful. I keep what flatters me.', 'I know. I was drawn that way.'], 'amused', 'wink'],
  [/\?|^(why|how|when|where|what|can|do|is|are|will)\b/, ['You will not like the answer. I do.', 'Ask me again when the room is darker.', 'I know. I am enjoying that you do not.'], 'mocking', 'none']
];
const bags = {};
export function pick(name, list = LINES[name]) { const b = bags[name] ||= []; if (!b.length) { b.push(...list); for (let i = b.length; i--;) { const j = Math.random() * (i + 1) | 0;[b[i], b[j]] = [b[j], b[i]]; } } return b.pop(); }
export function addLines(name, list) { if (LINES[name]) { LINES[name].push(...list); (bags[name] ||= []).push(...list); } }
