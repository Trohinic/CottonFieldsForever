/** Только статическая разметка; пользовательский текст добавляется через textContent/rich text. */
export function createShell(root) {
	root.innerHTML = `
    <div id="Game-App">
      <div class="page-top"><a class="wordmark" href="./index.html">Cotton Fields Forever</a><button type="button" class="text-button" data-action="menu">Меню · Esc</button></div>
      <header aria-label="Показатели плантации">
        <div id="current-date" tabindex="0" data-tooltip="ui:date"></div>
        <div id="plantation-stats"><div id="money-stat" class="plantation-stat" tabindex="0" data-tooltip="ui:money"></div><div id="slaves-stat" class="plantation-stat" tabindex="0" data-tooltip="ui:slaves"></div></div>
        <div id="slave-stats"><div id="slave-power" class="slave-stat" tabindex="0" data-tooltip="ui:power"></div><div id="slave-stress" class="slave-stat" tabindex="0" data-tooltip="ui:stress"></div></div>
        <div id="debug-stats" hidden></div>
      </header>
      <p class="page-note" id="Game-Note" hidden></p>
      <p class="page-note" id="Content-Notice" role="status" hidden></p>
      <main>
        <section id="work" class="window"><div class="window-head"><h1 tabindex="0" data-tooltip="ui:work">Работы</h1><span id="Free-Slaves" class="sub-value" aria-live="polite"></span></div><hr />
          <div class="window-body"><h2>Постоянные работы</h2><div class="work-columns"><span>Работа</span><span>Назначения</span><span>Рабы</span></div><div id="Permanent-Work"></div>
          <h2 class="section-divider">Временные работы</h2><div id="Temporary-Work"></div></div>
        </section>
        <section id="building" class="window"><div class="window-head"><h1 tabindex="0" data-tooltip="ui:buildings">Постройки</h1><span id="Farm-Limit" class="sub-value"></span></div><hr />
          <div class="window-body"><h2>Поля</h2><div id="farm-buildings" class="building-list"></div><h2 class="section-divider">Усадьба</h2><div id="other-buildings" class="building-list"></div><p id="Construction-Slots" class="panel-note"></p>
          <div class="building-legend"><span><i class="legend-built"></i>Построено</span><span><i class="legend-progress"></i>Строится</span><span><i></i>Недоступно</span></div></div>
        </section>
        <section id="desicions-window" class="window"><div class="window-head"><h1 tabindex="0" data-tooltip="ui:decisions">Решения</h1><span id="Decision-Count" class="sub-value"></span></div><hr /><div id="Decisions" class="window-body"></div></section>
      </main>
      <footer><section class="status-section" aria-label="Активные статусы"><h2 tabindex="0" data-tooltip="ui:statuses">Статусы</h2><div id="Statuses"></div></section><button id="next-month-button" type="button" data-action="next-month" data-tooltip="ui:next_month">Следующий месяц <span aria-hidden="true">→</span></button></footer>
      <div class="help-line"><span id="Keyboard-Hint">Esc · меню</span></div>
    </div>
    <p id="UI-Message" role="status" aria-live="polite" hidden></p>
    <div id="Event-Overlay" class="event-overlay" hidden><section class="event-window" role="dialog" aria-modal="true" aria-labelledby="Event-Title" aria-describedby="Event-Description" tabindex="-1"><h2 id="Event-Title" class="event-title"></h2><div id="Event-Description" class="event-description"></div><ul id="Event-Options" class="event-options"></ul></section></div>
    <div id="Menu-Overlay" class="modal-overlay" hidden><section class="modal-window" role="dialog" aria-modal="true" aria-labelledby="Menu-Title" tabindex="-1"><div class="modal-head"><h2 id="Menu-Title">Сохранение и загрузка</h2><button type="button" data-action="close-menu" aria-label="Закрыть меню">×</button></div>
      <form id="Save-Form"><label for="Save-Name">Имя сохранения</label><div class="form-row"><input id="Save-Name" name="name" placeholder="Автоматическое имя" autocomplete="off" /><button type="submit" id="Save-Button">Сохранить</button></div></form>
      <div id="Save-Slots" class="save-slots"></div><div class="modal-actions"><button type="button" id="Export-Button" data-action="export">Экспорт JSON</button><button type="button" data-action="import">Импорт JSON</button><button type="button" data-action="new-game">Новая игра</button></div>
    </section></div>
    <div id="Confirm-Overlay" class="modal-overlay" hidden><section class="modal-window compact-modal" role="dialog" aria-modal="true" aria-labelledby="Confirm-Title" tabindex="-1"><h2 id="Confirm-Title"></h2><p id="Confirm-Text"></p><div class="modal-actions"><button type="button" data-action="cancel-confirm">Отмена</button><button type="button" data-action="accept-confirm">Подтвердить</button></div></section></div>
    <div id="Recovery-Overlay" class="modal-overlay" hidden><section class="modal-window" role="alertdialog" aria-modal="true" aria-labelledby="Recovery-Title" tabindex="-1"><h2 id="Recovery-Title">Не удалось продолжить игру</h2><p id="Recovery-Text"></p><p>Загрузите сохранение или начните новую игру.</p><div id="Recovery-Slots" class="save-slots"></div><div class="modal-actions"><button type="button" data-action="import">Импорт JSON</button><button type="button" data-action="new-game">Новая игра</button></div></section></div>
    <div id="Error-Overlay" class="modal-overlay" hidden><section class="modal-window" role="alertdialog" aria-modal="true" aria-labelledby="Error-Title" tabindex="-1"><h2 id="Error-Title">Ошибка</h2><p id="Error-Text"></p><div class="modal-actions"><button type="button" data-action="download-log">Скачать лог</button><button type="button" data-action="close-error">Закрыть</button></div></section></div>
    <div id="Debug-Overlay" class="modal-overlay" data-tooltip-layer="4000" hidden><section class="modal-window debug-window" role="dialog" aria-modal="true" aria-labelledby="Debug-Title" tabindex="-1"><div class="modal-head"><h2 id="Debug-Title">Отладка</h2><button type="button" data-action="close-debug" aria-label="Закрыть отладку">×</button></div>
      <div class="debug-resources"><button type="button" data-action="debug-money" data-rich-text="+1k @money"></button><button type="button" data-action="debug-money-down" data-rich-text="−1k @money"></button><button type="button" data-action="debug-slaves">+10 рабов</button><button type="button" data-action="debug-slaves-down">−10 рабов</button><button type="button" data-action="debug-stress-up">+20 стресса</button><button type="button" data-action="debug-stress-down">−20 стресса</button></div>
      <label class="debug-toggle"><input type="checkbox" data-preference="hidden_content" /> Показывать скрытый контент</label><label class="debug-toggle"><input type="checkbox" data-preference="extra_stats" /> Показывать благодать и сложность</label><label class="debug-toggle"><input type="checkbox" data-preference="entity_metadata" /> Показывать ID и теги в тултипах</label>
      <form id="Debug-Form"><label for="Debug-Effect">Эффект или массив эффектов · JSON</label><textarea id="Debug-Effect" rows="6" spellcheck="false" placeholder='{"type":"effct_changeMoney","mode":"add","amount":10000}'></textarea><button type="submit" id="Execute-Effect">Исполнить эффект</button></form><p id="Debug-Message" role="status" aria-live="polite"></p>
    </section></div>
    <input id="Import-File" type="file" accept=".json,application/json" hidden />`
	const body = root.querySelector("#building .window-body")
	body.prepend(body.querySelector(".building-legend"))
	const download = document.createElement("button")
	download.type = "button"
	download.dataset.action = "download-log"
	download.textContent = "Скачать лог"
	root.querySelector("#Recovery-Overlay .modal-actions").prepend(download)
}
