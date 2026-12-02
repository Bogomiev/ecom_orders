// The memo «Уценка товара: отправить на согласование» — one A5 sheet, as the printed original: six steps and what to
// do at each answer of the office.
import { GuidePage } from "./guide-page";

export function MarkdownMemo() {
 return <GuidePage sheet>
  <div className="sheet-scroll">
   <main className="sheet">
    <div className="eyebrow">Памятка продавцу</div>
    <h1>Уценка товара: отправить на согласование</h1>
    <p className="lead">Офис согласует <b>каждую партию отдельно</b> (товар с одной датой производства). Ценник не меняют — товар <b>маркируют меткой уценки</b>.</p>

    <ol>
     <li><span className="num">1</span><span>В Панели магазина нажмите <span className="path">Товары → Уценка</span>, затем <span className="btn">Добавить товар на уценку</span></span></li>
     <li><span className="num">2</span><span><b>Отсканируйте штрихкод.</b> Повторный скан того же товара прибавит 1 шт (у весового — вес). <span className="note">Одна форма — один товар.</span></span></li>
     <li><span className="num">3</span><span>Укажите <b>дату производства</b>, <b>срок годности</b> и <b>«Годен до»</b> — как на упаковке. <span className="note">Хватит двух — третье посчитается.</span></span></li>
     <li><span className="num">4</span><span>Проверьте <b>количество</b> — штуки или вес в кг.</span></li>
     <li><span className="num">5</span><span><span className="phone">с телефона</span>Нажмите <span className="btn">Фото</span> — откроется камера. Снимите упаковку, чтобы <b>дата читалась</b>, → <b>Готово</b>.<br /><span className="phone">с компьютера</span><b>Комментарий обязателен</b>: что с товаром.</span></li>
     <li><span className="num">6</span><span>Нажмите <span className="btn">Отправить на согласование</span> <span className="note">Серая? Наведите — увидите, чего не хватает.</span></span></li>
    </ol>

    <h2>Ответ офиса — в окне «Уценка»</h2>
    <div className="statuses">
     <div className="st"><span className="chip wait">На согласовании</span><span>Ждите ответа, метку не клейте. Можно доснять фото.</span></div>
     <div className="st"><span className="chip ok">Согласована</span><span>Наклейте метку уценки. На кассе по метке — скидка из карточки.</span></div>
     <div className="st"><span className="chip no">Отклонена</span><span>Метку не клейте. Причина — в карточке. Нужны фото — добавьте партию заново.</span></div>
     <div className="st"><span className="chip done">Завершена</span><span>Товар <b>распродан</b> или партию нужно <b>убрать из списка</b> — откройте её и нажмите <span className="btn">Завершено</span> <span className="note">Можно и до ответа офиса.</span></span></div>
    </div>

    <div className="warn"><span className="mark">!</span><span><b>Срок истёк?</b> Это не уценка, а списание: <span className="path">Товары → Списания</span>.</span></div>
   </main>
  </div>
 </GuidePage>;
}
