// ============================================================
//  EDIT THIS FILE — all text on the site + what the AI guide knows
// ============================================================

export const profile = {
  name: 'Sachin',
  role: 'B.Tech CSE student & self-taught builder',
  location: 'Vadodara, India',
  from: 'Bihar, India',
  email: 'sachink36808@gmail.com',
  github: 'https://github.com/Sachinkushwaha02',   // <- change
  linkedin: 'https://www.linkedin.com/in/sachinkushwaha02/', // <- change
};

export const bot = { name: 'Pico' };

export const pages = [
  {
    id: 'home',
    label: 'Home',
    sign: 'HOME',
    say: "Namaste! I'm Pico, Sachin's travel partner. Walk around with WASD or arrow keys, climb the ladders, and cross the bridges — I'll follow you and explain every stop!",
    html: `
      <p class="eyebrow">Welcome, traveller</p>
      <h1>Hi, I'm <span class="grad">Sachin</span>.</h1>
      <p class="lead">I build things for the web and I love turning rough ideas into products people can actually use.</p>
      <div class="row">
        <button class="btn primary" data-go="about">Start the trail →</button>
        <button class="btn" data-go="projects">Jump to projects</button>
      </div>
</p>`,
  },
  {
    id: 'about',
    label: 'About',
    sign: 'ABOUT',
    say: "Sachin is a first-year B.Tech CSE student from Bihar, studying in Vadodara. He learns by building — and by breaking things and fixing them.",
    html: `
      <p class="eyebrow">About</p>
      <h2>Student by day, builder always.</h2>
      <p>I'm a B.Tech Computer Science student at Parul University, Vadodara. I come from Bihar, and a lot of what I build is aimed at problems I've seen around me — education, local business and everyday tools.</p>
      <ul class="facts">
        <li><b>Studying</b> B.Tech CSE, Parul University</li>
        <li><b>From</b> Bihar, India</li>
        <li><b>Style</b> Product thinking + hands-on debugging</li>
        <li><b>Currently</b> Learning c and web desine </li>
      </ul>`,
  },
  {
    id: 'skills',
    label: 'Skills',
    sign: 'SKILLS',
    say: "These are the tools. Some he knows well, some he's still learning — he picks things up fast.",
    html: `
      <p class="eyebrow">Skills</p>
      <h2>What's in the backpack</h2>
      <div class="chips">
        <span>HTML</span><span>CSS</span>
        <span class="soft">node.js (learning)</span><span class="soft">C (learning)</span><span class="soft">AI / LLM APIs (learning)</span>
        <span>Product thinking</span><span>Debugging</span>
      </div>
    </p>`,
  },
  {
    id: 'projects',
    label: 'Projects',
    sign: 'PROJECTS',
    say: "Here's what Sachin has built. Tap a card for details — and ask me if you want the story behind any of them.",
    html: `
      <p class="eyebrow">Projects</p>
      <h2>Things I've built</h2>
      <div class="cards">
        <article class="card">
          <h3>Rankupix</h3>
          <p>An educational platform for Bihar Board Class 10–12 students — notes, practice and exam prep in one place.</p>
          <div class="tags"><span>Education</span><span>Web</span></div>
                  </article>
        <article class="card dim">
          <h3>Next project</h3>
          <p>Coming soon. Add your own in <code>content.js</code>.</p>
        </article>
        <article class="card dim">
          <h3>This 3D portfolio</h3>
          <p>Three.js world with an AI travel-partner bot. You're standing in it.</p>
          <div class="tags"><span>Three.js</span><span>AI</span></div>
        </article>
        <article class="card dim">
          <h3>chat-anonymous</h3>
          <p>Anonymous Chat Online is a free, browser-based private chat platform designed for people who value their privacy. Unlike traditional messaging apps, we require no account creation, no email verification, and no personal information. Just pick a name, create a room, and start chatting.</p>
          <div class="tags"><span>Three.js</span><span>AI</span></div>
        </article>
      </div>`,
  },
  {
    id: 'contact',
    label: 'Contact',
    sign: 'CONTACT',
    say: "That's the end of the trail! If you liked the journey, say hello to Sachin — he replies to everyone.",
    html: `
      <p class="eyebrow">Contact</p>
      <h2>Let's build something.</h2>
      <p class="lead">Got an idea, an internship, or just want to chat? Reach out.</p>
      <div class="row">
        <a class="btn primary" href="mailto:${'sachink36808@gmail.com'}">Email me</a>
        <a class="btn" href="${profile.github}" target="_blank" rel="noopener">GitHub</a>
        <a class="btn" href="${profile.linkedin}" target="_blank" rel="noopener">LinkedIn</a>
      </div>`,
  },
];

// Plain-text knowledge the AI guide uses to answer visitors.
export const knowledge = `
Owner: Sachin. First-year B.Tech Computer Science student at Parul University, Vadodara, India. Originally from Bihar.
He is a self-directed builder with strong product thinking and likes debugging.
Skills: HTML, CSS, JavaScript, React, Node.js, Python, Git/GitHub, product thinking, debugging. Learning: Three.js, AI/LLM APIs.
Projects: Rankupix — an educational platform for Bihar Board Class 10-12 students (notes, practice, exam prep). This 3D portfolio itself (Three.js world with an AI guide bot).
Contact: email sachink36808@gmail.com. GitHub and LinkedIn buttons are on the Contact page.
The site: a 3D canyon. Each page is a ledge reached by an old rope-and-bamboo bridge and a ladder. The guide bot is called Pico.
`;
