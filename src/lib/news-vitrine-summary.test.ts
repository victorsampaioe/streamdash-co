import {describe,expect,it} from "vitest";
import {summarizeNews} from "./news-vitrine-summary";
describe("news summaries",()=>{
 it("handles long RSS text with no sentence terminator without blocking",()=>{
  const long="notícia sem pontuação ".repeat(1500);
  expect(summarizeNews(long,"Notícia")).toBe("");
 });
 it("preserves decimal numbers and rejects unfinished ellipsis",()=>{
  expect(summarizeNews("O clube investiu R$ 2,5 milhões no atleta. O próximo jogo será…","Mercado")).toBe("O clube investiu R$ 2,5 milhões no atleta.");
 });
 it("removes RSS wrappers, captions and photo credits before selecting a complete sentence",()=>{
  const raw="<![CDATA[<img src='https://example.org/a.jpg'/> Lateral saiu do clube em 2019 Divulgação/Coritiba O Araguaína anunciou a contratação do lateral-direito Rodrigo Ramos para a temporada de 2027. O jogador chega para reforçar o elenco.]]>";
  const result=summarizeNews(raw,"Araguaína anuncia lateral",190);
  expect(result).toContain("O Araguaína anunciou a contratação do lateral-direito Rodrigo Ramos para a temporada de 2027.");
  expect(result).not.toMatch(/CDATA|Divulgação|2019|…/);
 });
 it("omits an incomplete cached excerpt instead of inventing the ending",()=>{
  expect(summarizeNews("]]> O clube anunciou a contratação do lateral-direito Rodrigo Ramo…","Clube anuncia lateral")).toBe("");
 });
 it("keeps full sentences and honors the character limit",()=>{
  const first="O clube anunciou a contratação de um novo jogador.";
  const result=summarizeNews(first+" "+ "O atleta chega para disputar a próxima temporada com o restante do elenco.","Mercado da bola",70);
  expect(result).toBe(first);
 });
 it("removes HTML and decodes entities",()=>{
  expect(summarizeNews("&lt;p&gt;O filme chega aos cinemas em breve &amp; terá sessões especiais.&lt;/p&gt;","Estreia")).toBe("O filme chega aos cinemas em breve & terá sessões especiais.");
 });
 it("does not duplicate the headline or invent missing source text",()=>{
  expect(summarizeNews("O clube anunciou a contratação de um novo jogador.","O clube anunciou a contratação de um novo jogador")).toBe("");
  expect(summarizeNews(undefined,"Estreia")).toBe("");
 });
});
