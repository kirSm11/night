export const storyPages = [
  {
    speaker: "РАССКАЗЧИК",
    text: "Едва сойдя с корабля, вы замечаете на набережной хорошо одетого господина. Путь ему преграждает человек весьма подозрительного вида. Вскоре из-за угла склада появляются ещё двое.",
  },
  {
    speaker: "РАССКАЗЧИК",
    text: "Обрывки их разговора теряются в шуме прибоя и скрипе корабельных снастей, но по резким жестам становится ясно, что беседа принимает скверный оборот.",
  },
  {
    speaker: "РАССКАЗЧИК",
    text: "Один из незнакомцев хватает господина за воротник, другой бросается на него с кулаками. Прохожие спешат отвернуться. Вы же решаете вмешаться.",
  },
];
export const storyCards = [
  storyPages[0].text.slice(0, storyPages[0].text.indexOf(". ") + 1),
  storyPages[0].text.slice(storyPages[0].text.indexOf(". ") + 2),
  storyPages[1].text.split(" но ")[0],
  "но " + storyPages[1].text.split(" но ")[1],
  storyPages[2].text.slice(0, storyPages[2].text.indexOf(". ") + 1),
  storyPages[2].text.slice(storyPages[2].text.indexOf(". ") + 2),
];
