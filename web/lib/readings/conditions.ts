// 行星狀態的解讀草稿：對應工作台「行星狀態」分頁的計分項目。{p} 會換成行星名稱。

export const CONDITION_SOURCE = "Ptolemy《Tetrabiblos》I.17–20；Vettius Valens《Anthology》II–III；Abū Ma‘shar《Abbreviation》；Chris Brennan《Hellenistic Astrology》第 7–9 章";

export const CONDITIONS: Record<string, { label: string; pro: string; client: string; strength: number }> = {
  domicile: { label: "入廟", strength: 2, pro: "{p}在自己的廟宮，如主人在家，資源自足，能完整發揮本性。", client: "{p}代表的這部分在你身上發揮得很自然，是你可以放心依靠的能力。" },
  exaltation: { label: "入旺", strength: 2, pro: "{p}入旺，如貴賓受禮遇，表現被放大、受人尊崇，但也可能有過度張揚的傾向。", client: "{p}代表的特質在你身上特別亮眼，容易被看見、被肯定。" },
  triplicity: { label: "三分性主星", strength: 1, pro: "{p}為所在元素的當令三分性主星，得到同盟支持，表現穩定。", client: "{p}這方面有穩定的後援，做起來比較順。" },
  term: { label: "在自己的界", strength: 0, pro: "{p}在自己的界內，雖無大尊貴，仍有一定的自主空間。", client: "{p}這方面你有自己的一套方法，能小範圍地發揮。" },
  face: { label: "在自己的外觀", strength: 0, pro: "{p}在自己的外觀，屬最輕微的尊貴，像是勉強保住體面。", client: "{p}這方面你能撐住場面，但需要多花點力氣。" },
  detriment: { label: "落陷", strength: -2, pro: "{p}落陷，處在與本性相反的環境，行事常事倍功半，或以不自然的方式表現。", client: "{p}代表的部分對你來說比較不自在，常要繞路或花更多力氣，但也因此練出別人沒有的韌性。" },
  fall: { label: "入弱", strength: -2, pro: "{p}入弱，地位低落、不受重視，表現易被壓抑或貶低。", client: "{p}這方面你可能常覺得不被看重。學會肯定自己，是你的重要功課。" },
  peregrine: { label: "遊走", strength: -1, pro: "{p}遊走，無本質尊貴，像無家可歸的旅人，表現依賴環境與其他行星的支援。", client: "{p}這方面你比較需要外界的支持和好環境，跟對人、選對地方很重要。" },
  in_sect: { label: "屬於本盤陣營", strength: 1, pro: "{p}屬於本盤當令陣營，吉星更吉、凶星的傷害較能被控制。", client: "{p}的力量站在你這邊，較容易用在對你有利的地方。" },
  malefic_contrary_to_sect: { label: "不屬本盤陣營的凶星", strength: -2, pro: "{p}為不屬本盤陣營的凶星，是全盤最難處理的行星，其所在宮位與主管事項較易受損。", client: "{p}是你命盤中最需要小心的部分，它所在的領域常是人生的考驗，但也是最能讓你成長的地方。" },
  retrograde: { label: "逆行", strength: -1, pro: "{p}逆行，表現遲疑、反覆或向內，事情常需重來或延後。", client: "{p}這方面你常會反覆思考、重做或延後，慢一點不是壞事，給自己多一點時間。" },
  under_beams: { label: "在太陽光束下", strength: -1, pro: "{p}在太陽光束下（15° 內），力量被遮蔽、不易被看見，也可能帶有隱密性質。", client: "{p}這方面的才能比較低調，別人不一定看得到，需要你主動展現。" },
  received: { label: "被廟主接納", strength: 1, pro: "{p}被所在星座的廟主以相位接納，主人願意照應，困難較能化解。", client: "{p}這方面遇到困難時，常會有人或資源出現幫你一把。" },
  afflicted_by_contrary_malefic: { label: "被不同陣營凶星主宰或圍攻", strength: -2, pro: "{p}被不屬本盤陣營的凶星主宰或圍攻，所代表的事項較易受壓迫或損傷。", client: "{p}這方面可能比較常遇到外在壓力或阻礙，提早準備、保護好自己很重要。" },
  angular: { label: "在始宮", strength: 1, pro: "{p}在始宮（1、4、7、10 宮），有力而顯著，事情容易發生、被看見。", client: "{p}的影響在你生活中很明顯，是你人生的重要主題之一。" },
  cadent_bad: { label: "在不見上升的宮位", strength: -1, pro: "{p}與上升不合意（2、6、8、12 宮），與本人較疏離，事情不太受本人掌控。", client: "{p}這方面的事比較像是從外面發生在你身上，不容易完全由你決定。" },
};
