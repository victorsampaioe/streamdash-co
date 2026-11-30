// Reuse the production text-free generation behavior; caller must authenticate and atomically claim quota first.
const STYLE = {
  automatico: "immersive cinematic environment with emotional visual storytelling, realistic original scenery, no graphic design",
  acao: "high-energy cinematic action, striking movement, dramatic backlight, bold atmosphere",
  fantasia: "magical fantasy landscape, luminous architecture, enchanting light, intricate scenery",
  terror: "atmospheric horror, fog, dramatic shadows, mysterious empty setting, sophisticated suspense",
  suspense: "psychological thriller, nocturnal cinematic environment, moody contrast, careful mystery",
  romance: "romantic cinema, warm sunset, intimate poetic setting, subtle golden light",
  drama: "award-winning dramatic cinema, naturalistic photography, nuanced human emotion",
  ficcao: "epic science fiction, glowing futuristic city, rich cosmic lighting, advanced worldbuilding",
  animacao: "original stylized 3D animated adventure, expressive handcrafted shapes, joyful color",
  documentario: "prestige documentary cinematography, authentic places and rich natural detail"
};

const clean = (input, max) => String(input || "")
  .replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
const cleanStory = (overview, title) => {
  // Work names are kept for catalog selection but never passed into image generation.
  let withoutTitle = String(overview || "");
  const token = String(title || "").trim().toLowerCase();
  if (token) {
    for (let i = 0; i < 20; i++) {
      const index = withoutTitle.toLowerCase().indexOf(token);
      if (index < 0) break;
      withoutTitle = withoutTitle.slice(0, index) + "the story" + withoutTitle.slice(index + token.length);
    }
  }
  return withoutTitle
    .replace(/\b(?:19|20)\d{2}\b/g, "")
    .replace(/(?:write|print|draw|display|include|render|show)\s+(?:the\s+)?(?:title|text|words|letters|logo|name|caption|credits)[^.!?]{0,100}/gi, "")
    .trim();
};

const respond=(value,status)=>({body:value,status});
export function validateVitrinePrompt(body){
 if(!body||typeof body!=="object"||Array.isArray(body))throw Error("invalid_prompt");
 for(const k of ["title","overview","genre","style","format","mediaType"])if(body[k]!=null&&typeof body[k]!=="string")throw Error("invalid_prompt");
 if(!clean(body.title,150))throw Error("invalid_prompt");
 return {title:clean(body.title,150),overview:clean(body.overview,700),genre:clean(body.genre,150),style:body.style,format:body.format,mediaType:body.mediaType};
}
export async function generateVitrineScene(input,env,quota){
 if(!env.AI||quota?.allowed!==true)throw Error("generation_unavailable");
 const body=validateVitrinePrompt(input),origin="";
      const title = clean(body.title, 150);
      const overview = clean(body.overview, 700);
      const genre = clean(body.genre || body.genres?.join?.(", "), 150);
      // Release year is intentionally excluded from the image model prompt.
      const mediaType = body.mediaType === "tv" ? "tv" : "movie";
      const chosenStyle = Object.hasOwn(STYLE, body.style) ? body.style : "automatico";
      const format = ["feed","story","landscape"].includes(body.format) ? body.format : "feed";
      if (!title) return respond({error:"Escolha um filme ou série."},400,origin);


      const formatHint = format === "story"
        ? "portrait composition 9:16, subject near the upper center, plenty of readable dark space"
        : format === "landscape"
          ? "wide cinematic scene 21:9, central subject toward right, dark left side for information overlays"
          : "square 1:1 composition, central dramatic subject with clear negative space near bottom";
      // Guardrail: only an unlettered background plate is generated.
      // The movie title/year are used to select the item in the app, NEVER
      // as image-prompt tokens. The template handles text, logo and poster.
      const visualPremise = cleanStory(overview, title);
      const prompt = [
        "Generate ONLY a completely TEXT-FREE original cinematic BACKGROUND SCENE, like a single natural film frame. NOT a movie poster, book cover, advert, graphic design, key art, or title card.",
        "HIGHEST PRIORITY / HARD RESTRICTION: NO visible text of ANY kind anywhere in the image. No words, letters, alphabetic characters, numbers, years, titles, subtitles, credits, captions, logos, watermarks, branding, readable symbols, lettering, typography or calligraphy.",
        "Any sign, shop front, street sign, billboard, vehicle plate, computer screen, clothing patch, packaging or book must have completely blank, unmarked surfaces. NO invented or distorted fake lettering either.",
        visualPremise ? "Visual-only story inspiration (never transcribe names or phrases): " + JSON.stringify(visualPremise) + "." : "Compose a distinctive original scene that conveys the selected genre without any writing.",
        genre ? "Genres and mood, VISUAL INTERPRETATION ONLY: " + JSON.stringify(genre) + "." : "",
        "Depict the story through setting, cinematic lighting, action, environment, colors and mood, without using any literal printed text.",
        "Original fictional scenery. Do not copy existing film posters, character likenesses, actor faces, trademarks or shots.",
        "Visual atmosphere: " + STYLE[chosenStyle] + ".",
        "No title area, no text banner, no promotional typography: this is ONLY the scenery layer behind a separately composited poster, title and description in the website.",
        formatHint + ".",
        "FINAL STRICT CHECK: The final pixels must depict scenery and figures only. Absolutely ZERO letters, words, dates, digits, logos, labels, watermarks, signs with writing or typographic marks, anywhere."
      ].filter(Boolean).join(" ");
      const outputSize = format === "story" ? [768,1344] : format === "landscape" ? [1536,576] : [1024,1024];
      let encodedImage = "";
      let mime = "image/png";
      let textGuard = "unchecked";
      let autoRetries = 0;
      // The quota is claimed ONCE before this loop: a visual retry never
      // consumes a second reseller credit.
      for (let attempt = 0; attempt < 2; attempt++) {
        const instruction = attempt === 0 ? prompt : prompt +
          " STRICT RETRY DUE TO DETECTED WRITING IN PRIOR OUTPUT: absolutely NO shop signs, logos, billboards, screen UI, posters, packaging, labels, letters, numbers or shapes resembling typography; use blank seamless surfaces and natural scenery only.";
        const form = new FormData();
        form.append("prompt", instruction);
        form.append("width", String(outputSize[0]));
        form.append("height", String(outputSize[1]));
        const encoded = new Response(form);
        let result;
        try {
          result = await env.AI.run("@cf/black-forest-labs/flux-2-klein-4b", {
            multipart:{body:encoded.body,contentType:encoded.headers.get("content-type")}
          });
        } catch (primaryError) {
          console.error("vitrine flux2 inference failed",String(primaryError).slice(0,120));
          result = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", {
            prompt:instruction,steps:8
          });
        }
        encodedImage = result && typeof result.image === "string" ? result.image : "";
        if (!encodedImage || encodedImage.length < 256) {
          return respond({error:"A IA não conseguiu gerar a imagem. Tente outro estilo.",remaining:quota.remaining,limit:5},502,origin);
        }
        mime = encodedImage.startsWith("/9j/") ? "image/jpeg" : "image/png";

        // OCR-style safety check on the GENERATED BACKGROUND ONLY.
        // It never examines the title/description added later by our template.
        // Model errors do not count as text detections (and do not cause
        // wasteful regeneration). A positive detection triggers ONE retry.
        let containsText = null;
        try {
          const vision = await env.AI.run("@cf/moondream/moondream3.1-9B-A2B", {
            task:"query",
            image:"data:" + mime + ";base64," + encodedImage,
            question:"Inspect the image carefully for ANY visible writing. Are there readable or fake letters, words, digits, years, film titles, labels, text on billboards, logos or watermarks anywhere in this image? Respond with exactly YES or NO. YES if any typography is visible. NO if this is only imagery without any written characters.",
            reasoning:false,temperature:0,max_tokens:12,stream:false
          });
          const answer = String(vision?.answer || "").trim().toUpperCase();
          if (/^YES\b/.test(answer)) containsText = true;
          else if (/^NO\b/.test(answer)) containsText = false;
        } catch (scanError) {
          console.warn("vitrine background text check unavailable", String(scanError).slice(0,100));
        }
        if (containsText === true) {
          autoRetries++;
          if (attempt === 1) {
            return respond({
              error:"A IA adicionou texto ao cenário em duas tentativas. A imagem foi bloqueada para não divulgar uma arte com letras. Tente outro estilo.",
              remaining:quota.remaining,
              limit:5
            },422,origin);
          }
          continue;
        }
        textGuard = containsText === false ? "passed" : "unavailable";
        break;
      }
      return respond({
        image:"data:" + mime + ";base64," + encodedImage,
        image_mode:"background_only_no_text",
        prompt_version:"text_free_v3",
        text_guard:textGuard,
        auto_retries:autoRetries,
        remaining:quota.remaining,
        used:quota.used,
        limit:5,
        generated_by:"Cloudflare Workers AI"
      },200,origin);

}
