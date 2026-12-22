/** 초6 듣기 1회 — 사람이 직접 쓴 회차 (2026-12-14 시안) */
import type { SetSpec } from "../spec.ts";

export const spec: SetSpec = {
  title: "초6 1회",
  gradeLevel: "elem6",
  speechSpeed: 0.8,
  folder: "초6 듣기",
  questions: [
    {
      order: 1,
      type: "목적",
      instruction: "대화를 듣고, 여자아이가 남자아이를 찾은 목적을 고르시오.",
      lines: [
        ["W", "Hi, Junho. Here is your comic book."],
        ["M", "Oh, Sora! Did you finish it already?"],
        ["W", "Yes. It was really funny. Thank you."],
        ["M", "You're welcome. Do you want to read the next one?"],
        ["W", "Sure. But I have to go home now."],
        ["M", "Okay. I'll bring it to school tomorrow."],
      ],
      choices: ["빌린 만화책을 돌려주려고", "만화책을 같이 읽으려고", "같이 숙제를 하려고", "새 만화책을 사 주려고"],
      answer: 1,
      clue: "Hi, Junho. Here is your comic book.",
      explanation:
        "여자는 남자에게 빌린 만화책을 다 읽고 돌려주러 왔다. 다음 권은 내일 학교에서 받기로 했으므로 같이 읽으려고 온 것이 아니다. 따라서 답은 ①이다.",
      translation: [
        "W: 안녕, 준호야. 여기 네 만화책.",
        "M: 아, 소라야! 벌써 다 읽었어?",
        "W: 응. 정말 웃겼어. 고마워.",
        "M: 천만에. 다음 권도 읽을래?",
        "W: 좋아. 그런데 나 지금 집에 가야 해.",
        "M: 알았어. 내일 학교에 가져갈게.",
      ].join("\n"),
    },
    {
      order: 2,
      type: "내용에 알맞은 그림",
      instruction: "대화를 듣고, 남자아이가 되고 싶은 직업을 고르시오.",
      lines: [
        ["W", "Minsu, what do you want to be in the future?"],
        ["M", "I want to be a vet."],
        ["W", "A vet? Why?"],
        ["M", "Because I love animals. I have two dogs at home."],
        ["W", "That's great. I want to be a pilot. I like flying."],
        ["M", "Cool! You will be a good pilot."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 3,
      clue: "I want to be a vet.",
      explanation:
        "남자는 동물을 좋아해서 수의사가 되고 싶다고 했다. 비행기 조종사는 여자의 장래 희망이다. 따라서 답은 ③이다.",
      figure: {
        kind: "grid4",
        spots: [[0.05, 0.09], [0.55, 0.09], [0.05, 0.59], [0.55, 0.59]],
        scene:
          "Four separate pictures of jobs as four choices, cute children's book style, no writing or letters anywhere. " +
          "① a young airplane PILOT in a pilot uniform and cap, standing in front of an airplane. " +
          "② a DOCTOR in a white coat with a stethoscope, checking a sick child (a person, no animals). " +
          "③ a VET in a white coat with a stethoscope, gently checking a small DOG on an exam table. " +
          "④ a CHEF in a tall white chef hat, cooking with a frying pan in a kitchen.",
      },
      translation: [
        "W: 민수야, 너는 나중에 뭐가 되고 싶어?",
        "M: 나는 수의사가 되고 싶어.",
        "W: 수의사? 왜?",
        "M: 동물을 정말 좋아하거든. 집에 개가 두 마리 있어.",
        "W: 멋지다. 나는 비행기 조종사가 되고 싶어. 하늘을 나는 게 좋아.",
        "M: 멋지다! 너는 좋은 조종사가 될 거야.",
      ].join("\n"),
    },
    {
      order: 3,
      type: "할 일",
      instruction: "대화를 듣고, 여자아이가 이번 주말에 할 일을 고르시오.",
      lines: [
        ["M", "Yuna, what are you going to do this weekend?"],
        ["W", "I'm going to visit my grandma in Jeonju."],
        ["M", "Are you going to go by car?"],
        ["W", "No. I'm going to take the train with my dad."],
        ["M", "What will you do there?"],
        ["W", "We will make dumplings with my grandma. How about you?"],
        ["M", "I'm going to see a movie with my brother."],
      ],
      choices: ["아빠와 자동차로 여행하기", "할머니와 만두 만들기", "형과 영화 보기", "할머니와 시장 구경하기"],
      answer: 2,
      clue: "We will make dumplings with my grandma. How about you?",
      explanation:
        "여자는 주말에 아빠와 기차를 타고 전주 할머니 댁에 가서 할머니와 만두를 만들 것이다. 자동차는 타지 않고, 영화 보기는 남자의 계획이다. 따라서 답은 ②이다.",
      translation: [
        "M: 유나야, 이번 주말에 뭐 할 거야?",
        "W: 전주에 계신 할머니 댁에 갈 거야.",
        "M: 차 타고 가?",
        "W: 아니. 아빠랑 기차 탈 거야.",
        "M: 거기서 뭐 할 거야?",
        "W: 할머니랑 만두를 만들 거야. 너는?",
        "M: 나는 형이랑 영화 볼 거야.",
      ].join("\n"),
    },
    {
      order: 4,
      type: "내용에 알맞은 그림",
      instruction: "대화를 듣고, 남자아이의 형을 고르시오.",
      lines: [
        ["W", "Hojin, who is this boy in the photo?"],
        ["M", "That's my brother, Hyunwoo. He is fourteen."],
        ["W", "He has curly hair. Your hair is straight."],
        ["M", "Yes. And he doesn't wear glasses."],
        ["W", "Oh, he is wearing a cap."],
        ["M", "Right. He always wears his baseball cap."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 4,
      clue: "He has curly hair. Your hair is straight.",
      explanation:
        "남자의 형은 곱슬머리이고, 안경을 쓰지 않으며, 야구 모자를 쓰고 있다. 따라서 답은 ④이다.",
      figure: {
        kind: "grid4",
        scene:
          "Four teenage boys (about 14 years old) as four choices, each shown from the chest up, same T-shirt, cute children's book style, no writing or letters anywhere. " +
          "① a boy with CURLY hair, wearing round GLASSES and a BASEBALL CAP. " +
          "② a boy with STRAIGHT hair, NO glasses, wearing a BASEBALL CAP. " +
          "③ a boy with CURLY hair, NO glasses, NO cap (his curly hair is fully visible). " +
          "④ a boy with CURLY hair (curls showing under the cap), NO glasses, wearing a BASEBALL CAP.",
      },
      translation: [
        "W: 호진아, 사진 속 이 남자아이는 누구야?",
        "M: 우리 형 현우야. 열네 살이야.",
        "W: 곱슬머리네. 네 머리는 생머리인데.",
        "M: 응. 그리고 형은 안경을 안 써.",
        "W: 아, 모자를 쓰고 있구나.",
        "M: 맞아. 형은 늘 야구 모자를 써.",
      ].join("\n"),
    },
    {
      order: 5,
      type: "위치",
      instruction: "대화를 듣고, 남자아이가 찾는 공책의 위치를 고르시오.",
      lines: [
        ["M", "Mom, where is my science notebook?"],
        ["W", "Did you look in your bag?"],
        ["M", "Yes, but it's not in my bag."],
        ["W", "Hmm. Is it on your bed?"],
        ["M", "No, it's not there."],
        ["W", "Look under your desk. I saw a notebook there this morning."],
        ["M", "Oh, here it is! Thanks, Mom."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 2,
      clue: "Look under your desk. I saw a notebook there this morning.",
      explanation:
        "가방 안과 침대 위에는 없었고, 엄마 말대로 책상 아래에서 공책을 찾았다. 따라서 답은 ②이다.",
      figure: {
        kind: "figure4",
        spots: [[0.14, 0.71], [0.48, 0.62], [0.62, 0.71], [0.86, 0.71]],
        scene:
          "A child's bedroom seen from the front, cute children's book style, no writing or letters anywhere. " +
          "Four clear places where the numbers ①~④ will be put: " +
          "① the top of a BED with a blanket and pillow (left side of the room); " +
          "② the floor UNDER a study DESK (center); " +
          "③ an open SCHOOLBAG on a chair next to the desk; " +
          "④ a BOOKSHELF on the right wall. " +
          "Do NOT draw a notebook anywhere, so the picture does not give away the answer. Keep the four places well apart and easy to see.",
      },
      translation: [
        "M: 엄마, 제 과학 공책 어디 있어요?",
        "W: 가방 안은 봤니?",
        "M: 네, 그런데 가방에 없어요.",
        "W: 음. 침대 위에 있니?",
        "M: 아뇨, 거기 없어요.",
        "W: 책상 밑을 봐. 오늘 아침에 거기서 공책을 봤어.",
        "M: 아, 여기 있다! 고마워요, 엄마.",
      ].join("\n"),
    },
    {
      order: 6,
      type: "내용에 일치하는 그림",
      instruction: "다음을 듣고, 여자아이가 말한 내용과 일치하는 고양이를 고르시오.",
      lines: [
        [
          "W",
          "Hello, I'm Jieun. Let me tell you about my cat, Coco. " +
            "She is three years old. She is white, but her tail is black. " +
            "She has big green eyes. She wears a red ribbon on her neck. " +
            "She likes sleeping in a small box. I love her so much.",
        ],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "She is white, but her tail is black.",
      explanation:
        "여자의 고양이 코코는 몸이 하얗고 꼬리만 까맣고, 목에 빨간 리본을 달고 있다. 따라서 답은 ①이다.",
      figure: {
        kind: "grid4",
        scene:
          "Four cats as four choices, each sitting and facing front, all with big green eyes, cute children's book style in color, no writing or letters anywhere. " +
          "① a WHITE cat with a BLACK TAIL, wearing a RED RIBBON on its neck. " +
          "② a BLACK cat with a WHITE TAIL, wearing a RED RIBBON on its neck. " +
          "③ a WHITE cat with a BLACK TAIL, NO ribbon (bare neck). " +
          "④ an all-WHITE cat (white tail too), wearing a RED RIBBON on its neck.",
      },
      translation: [
        "W: 안녕하세요, 저는 지은이에요. 제 고양이 코코를 소개할게요. 코코는 세 살이에요. 몸은 하얀데 꼬리는 까매요. 커다란 초록 눈을 가졌어요. 목에 빨간 리본을 달고 있어요. 작은 상자 안에서 자는 걸 좋아해요. 저는 코코를 정말 사랑해요.",
      ].join("\n"),
    },
    {
      order: 7,
      type: "구체적인 내용",
      instruction: "대화를 듣고, 두 사람이 만나기로 한 장소를 고르시오.",
      lines: [
        ["W", "Daniel, let's go to the library on Saturday."],
        ["M", "Sounds good. Where should we meet?"],
        ["W", "How about at the school gate?"],
        ["M", "That's far from my house. Let's meet in front of Haneul Park."],
        ["W", "Okay. The park is next to the library. What time?"],
        ["M", "At ten. Don't be late!"],
        ["W", "I won't. See you then."],
      ],
      choices: ["학교 정문", "도서관 앞", "하늘 공원 앞", "버스 정류장"],
      answer: 3,
      clue: "That's far from my house. Let's meet in front of Haneul Park.",
      explanation:
        "여자가 학교 정문을 말했지만 남자가 집에서 멀다며 하늘 공원 앞에서 만나자고 했고, 여자가 좋다고 했다. 도서관은 함께 갈 곳이다. 따라서 답은 ③이다.",
      translation: [
        "W: 대니얼, 토요일에 도서관에 가자.",
        "M: 좋아. 어디서 만날까?",
        "W: 학교 정문 어때?",
        "M: 거긴 우리 집에서 멀어. 하늘 공원 앞에서 만나자.",
        "W: 그래. 공원이 도서관 옆이지. 몇 시에?",
        "M: 10시에. 늦지 마!",
        "W: 안 늦을게. 그때 보자.",
      ].join("\n"),
    },
    {
      order: 8,
      type: "못 하는 이유",
      instruction: "대화를 듣고, 여자아이가 축구 경기를 보러 갈 수 없는 이유를 고르시오.",
      lines: [
        ["M", "Jisu, I have two tickets for the soccer game on Sunday."],
        ["W", "Wow! That sounds exciting."],
        ["M", "Do you want to come with me?"],
        ["W", "I'd love to, but I can't."],
        ["M", "Why not? Do you have a piano lesson?"],
        ["W", "No. I have to take care of my little sister. My parents will go to a wedding."],
        ["M", "Oh, I see. Maybe next time."],
      ],
      choices: ["여동생을 돌봐야 해서", "피아노 수업에 가야 해서", "결혼식에 가야 해서", "숙제를 해야 해서"],
      answer: 1,
      clue: "No. I have to take care of my little sister. My parents will go to a wedding.",
      explanation:
        "여자는 부모님이 결혼식에 가셔서 여동생을 돌봐야 하기 때문에 축구 경기를 보러 갈 수 없다. 피아노 수업은 아니라고 했고, 결혼식에 가는 사람은 부모님이다. 따라서 답은 ①이다.",
      translation: [
        "M: 지수야, 나한테 일요일 축구 경기 표가 두 장 있어.",
        "W: 우와! 신나겠다.",
        "M: 나랑 같이 갈래?",
        "W: 정말 가고 싶은데, 못 가.",
        "M: 왜? 피아노 수업 있어?",
        "W: 아니. 여동생을 돌봐야 해. 부모님이 결혼식에 가시거든.",
        "M: 아, 그렇구나. 다음에 가자.",
      ].join("\n"),
    },
    {
      order: 9,
      type: "내용 일치",
      instruction: "다음을 듣고, 남자아이가 말한 내용과 일치하지 않는 것을 고르시오.",
      lines: [
        [
          "M",
          "Hi, I'm Kevin. I'm from Canada. Now I live in Seoul with my family. " +
            "I came here last year. I go to Hanbit Elementary School. I'm in the sixth grade. " +
            "My favorite subject is P.E. After school, I play basketball with my friends. " +
            "I want to be a basketball player.",
        ],
      ],
      choices: ["캐나다에서 왔다.", "방과 후에 친구들과 농구를 한다.", "가장 좋아하는 과목은 체육이다.", "3년 전에 서울에 왔다."],
      answer: 4,
      clue: "I came here last year.",
      explanation:
        "남자는 서울에 작년에 왔다고 했으므로 3년 전에 왔다는 ④가 일치하지 않는다. 따라서 답은 ④이다.",
      translation: [
        "M: 안녕, 나는 케빈이야. 나는 캐나다에서 왔어. 지금은 가족과 함께 서울에 살아. 작년에 여기 왔어. 나는 한빛 초등학교에 다니고, 6학년이야. 가장 좋아하는 과목은 체육이야. 방과 후에는 친구들과 농구를 해. 나는 농구 선수가 되고 싶어.",
      ].join("\n"),
    },
    {
      order: 10,
      type: "구체적인 내용",
      instruction: "대화를 듣고, 키가 가장 큰 사람을 고르시오.",
      lines: [
        ["W", "Jihun, how tall are you?"],
        ["M", "I'm 150 centimeters. How about you, Hana?"],
        ["W", "I'm 152. I'm taller than you!"],
        ["M", "But Minho is taller than you. He's 158."],
        ["W", "Wow. What about Sujin?"],
        ["M", "She's 155. She's shorter than Minho."],
      ],
      choices: ["하나", "민호", "수진", "지훈"],
      answer: 2,
      clue: "But Minho is taller than you. He's 158.",
      explanation:
        "지훈이는 150cm, 하나는 152cm, 민호는 158cm, 수진이는 155cm이다. 가장 키가 큰 사람은 민호이다. 따라서 답은 ②이다.",
      translation: [
        "W: 지훈아, 너 키가 몇이야?",
        "M: 150센티미터야. 하나 너는?",
        "W: 나는 152야. 내가 너보다 크다!",
        "M: 그런데 민호가 너보다 커. 158이야.",
        "W: 우와. 수진이는?",
        "M: 155야. 민호보다 작아.",
      ].join("\n"),
    },
    {
      order: 11,
      type: "위치",
      instruction: "대화를 듣고, 우체국의 위치를 고르시오.",
      lines: [
        ["W", "Excuse me. Where is the post office?"],
        ["M", "Go straight one block and turn left."],
        ["W", "Go straight one block and turn left?"],
        ["M", "Yes. Then it's on your right."],
        ["W", "On my right?"],
        ["M", "Yes. It's next to the hospital. You can't miss it."],
        ["W", "Thank you so much."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 3,
      clue: "It's next to the hospital.",
      explanation:
        "출발점에서 한 블록 곧장 간 뒤 왼쪽으로 돌면 오른쪽에 있고, 병원 바로 옆 건물이 우체국이다. 따라서 답은 ③이다.",
      figure: {
        kind: "figure4",
        spots: [[0.38, 0.69], [0.62, 0.30], [0.36, 0.40], [0.62, 0.72]],
        scene:
          "A simple town map seen from above, flat children's book style, no writing or letters anywhere (use icons only). " +
          "A STAR marks the starting point at the bottom center, on a road that goes straight UP. " +
          "One block up, that road meets a crossroad that goes LEFT and RIGHT. " +
          "Four blank buildings where the numbers ①~④ will be put: " +
          "① on the main road BEFORE the crossroad, on the left side, next to a small park with trees. " +
          "② after turning RIGHT at the crossroad, on the upper side of the road, next to a flower shop (flower icon). " +
          "③ after turning LEFT at the crossroad, on the UPPER side of the road, right next to a BAKERY (bread icon on its roof). " +
          "④ after turning LEFT at the crossroad, on the LOWER side of the road, right next to a HOSPITAL (red cross icon), directly across the road from the bakery. " +
          "So building ③ is next to the bakery and across the road from the hospital.",
      },
      translation: [
        "W: 실례합니다. 우체국이 어디 있나요?",
        "M: 한 블록 곧장 가서 왼쪽으로 도세요.",
        "W: 한 블록 곧장 가서 왼쪽으로요?",
        "M: 네. 그러면 오른쪽에 있어요.",
        "W: 제 오른쪽이요?",
        "M: 네. 병원 바로 옆이에요. 쉽게 찾으실 거예요.",
        "W: 정말 고맙습니다.",
      ].join("\n"),
    },
    {
      order: 12,
      type: "무엇에 관한 내용",
      instruction: "다음을 듣고, 무엇에 관한 내용인지 고르시오.",
      lines: [
        [
          "W",
          "Do you want to be healthy? Here are some tips. " +
            "First, you should eat lots of fruit and vegetables. " +
            "Second, you should exercise every day. You can walk or ride a bike. " +
            "Third, you should go to bed early. " +
            "Don't play computer games late at night.",
        ],
      ],
      choices: ["좋아하는 음식", "자전거 타는 방법", "건강하게 지내는 방법", "컴퓨터 게임의 문제점"],
      answer: 3,
      clue: "Do you want to be healthy? Here are some tips.",
      explanation:
        "건강해지고 싶은지 물은 뒤 과일과 채소 먹기, 매일 운동하기, 일찍 자기를 차례로 말했으므로 건강하게 지내는 방법에 관한 내용이다. 따라서 답은 ③이다.",
      translation: [
        "W: 건강해지고 싶나요? 몇 가지 방법을 알려 줄게요. 첫째, 과일과 채소를 많이 먹어야 해요. 둘째, 매일 운동해야 해요. 걷거나 자전거를 타도 돼요. 셋째, 일찍 자야 해요. 밤늦게 컴퓨터 게임을 하지 마세요.",
      ].join("\n"),
    },
    {
      order: 13,
      type: "그림에 알맞은 설명",
      instruction: "그림을 보고, 그림에 알맞은 설명을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["W", "It's raining in the park."],
        ["ANN", "Number two."],
        ["M", "A boy is reading a book under the tree."],
        ["ANN", "Number three."],
        ["W", "A girl is riding a bike."],
        ["ANN", "Number four."],
        ["M", "A dog is sleeping on the bench."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 2,
      clue: "A boy is reading a book under the tree.",
      explanation:
        "그림 속 공원은 맑고, 남자아이가 나무 아래에서 책을 읽고 있다. 여자아이는 연을 날리고 있고, 개는 풀밭을 달리고 있다. 따라서 답은 ②이다.",
      figure: {
        kind: "plain",
        scene:
          "One picture of a park on a SUNNY day with a bright sun and blue sky, cute children's book style, no writing or letters anywhere. " +
          "A BOY is sitting under a big TREE, READING a book. " +
          "A GIRL is standing on the grass FLYING a KITE (she is not on a bike, and there is no bike anywhere). " +
          "A small DOG is RUNNING on the grass. " +
          "An EMPTY wooden bench is on the side (nothing on the bench). No rain, no umbrellas.",
      },
      translation: [
        "① W: 공원에 비가 오고 있다.",
        "② M: 남자아이가 나무 아래에서 책을 읽고 있다.",
        "③ W: 여자아이가 자전거를 타고 있다.",
        "④ M: 개 한 마리가 벤치 위에서 자고 있다.",
      ].join("\n"),
    },
    {
      order: 14,
      type: "그림 2개 상황",
      instruction: "두 그림을 보고, 상황에 알맞은 대화를 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["W", "What's wrong?"],
        ["M", "I hurt my leg."],
        ["ANN", "Number two."],
        ["W", "What did you eat?"],
        ["M", "I ate pizza."],
        ["ANN", "Number three."],
        ["W", "What's wrong?"],
        ["M", "I have a stomachache. I ate too much ice cream."],
        ["ANN", "Number four."],
        ["W", "What's wrong?"],
        ["M", "I lost my bike."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 3,
      clue: "I have a stomachache. I ate too much ice cream.",
      explanation:
        "첫 그림에서 남자아이가 아이스크림을 많이 먹었고, 두 번째 그림에서 배를 잡고 아파하며 엄마가 걱정하고 있다. 아이스크림을 너무 많이 먹어서 배가 아프다는 ③이 알맞다. 따라서 답은 ③이다.",
      figure: {
        kind: "plain",
        scene:
          "Two panels side by side showing BEFORE and AFTER, cute children's book style, no writing or letters anywhere, no arrows with words. " +
          "LEFT panel: a boy sitting at a kitchen table happily eating ICE CREAM, with THREE big bowls of ice cream in front of him (no pizza). " +
          "RIGHT panel: the same boy lying on a sofa, holding his STOMACH with both hands, with a painful face; " +
          "his MOTHER stands beside him, bending down and looking worried, about to ask him a question. His legs look fine.",
      },
      translation: [
        "① W: 무슨 일이니? / M: 다리를 다쳤어요.",
        "② W: 뭘 먹었니? / M: 피자를 먹었어요.",
        "③ W: 무슨 일이니? / M: 배가 아파요. 아이스크림을 너무 많이 먹었어요.",
        "④ W: 무슨 일이니? / M: 자전거를 잃어버렸어요.",
      ].join("\n"),
    },
    {
      order: 15,
      type: "자연스럽지 않은 대화",
      instruction: "다음을 듣고, 두 사람의 대화가 자연스럽지 않은 것을 고르시오.",
      lines: [
        ["ANN", "Number one."],
        ["M", "What will you do tomorrow?"],
        ["W", "I went to the zoo."],
        ["ANN", "Number two."],
        ["M", "Why are you so happy?"],
        ["W", "Because I got a new bike."],
        ["ANN", "Number three."],
        ["M", "Can I use your eraser?"],
        ["W", "Sure. Here you are."],
        ["ANN", "Number four."],
        ["M", "I'm sorry I'm late."],
        ["W", "That's okay."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "What will you do tomorrow?",
      explanation:
        "내일 무엇을 할지 물었는데 동물원에 갔다고 지난 일로 답했으므로 ①의 대화가 자연스럽지 않다. 따라서 답은 ①이다.",
      translation: [
        "① M: 내일 뭐 할 거야? / W: 나는 동물원에 갔어.",
        "② M: 왜 그렇게 기분이 좋아? / W: 새 자전거가 생겼거든.",
        "③ M: 네 지우개 써도 돼? / W: 그럼. 여기 있어.",
        "④ M: 늦어서 미안해. / W: 괜찮아.",
      ].join("\n"),
    },
    {
      order: 16,
      type: "알맞게 짝지어진 것",
      instruction: "대화를 듣고, 여자가 탈 기차의 출발 시각과 승강장이 바르게 짝지어진 것을 고르시오.",
      lines: [
        ["W", "Excuse me. What time is the next train to Busan?"],
        ["M", "There's one at eight ten, but there are no seats."],
        ["W", "Oh, no. When is the next one?"],
        ["M", "At eight thirty."],
        ["W", "Okay. I'll take that one. Where can I get on?"],
        ["M", "Go to Platform five."],
        ["W", "Platform nine?"],
        ["M", "No, Platform five. It's over there."],
      ],
      choices: ["8:10 – 5번 승강장", "8:10 – 9번 승강장", "8:30 – 9번 승강장", "8:30 – 5번 승강장"],
      answer: 4,
      clue: "Okay. I'll take that one. Where can I get on?",
      explanation:
        "8시 10분 기차는 자리가 없어서 여자는 8시 30분 기차를 타기로 했고, 승강장은 9번이 아니라 5번이다. 따라서 답은 ④이다.",
      translation: [
        "W: 실례합니다. 부산 가는 다음 기차는 몇 시에 있나요?",
        "M: 8시 10분에 하나 있는데, 자리가 없어요.",
        "W: 아, 이런. 그다음 기차는 언제예요?",
        "M: 8시 30분이요.",
        "W: 좋아요. 그걸 탈게요. 어디서 타요?",
        "M: 5번 승강장으로 가세요.",
        "W: 9번 승강장이요?",
        "M: 아니요, 5번 승강장이요. 저쪽이에요.",
      ].join("\n"),
    },
    {
      order: 17,
      type: "이어질 응답(알맞지 않은 것)",
      instruction: "대화를 듣고, 마지막 말에 이어질 응답으로 알맞지 않은 것을 고르시오.",
      lines: [
        ["W", "Hi, Tom. What did you do yesterday?"],
        ["M", "I went to the science museum with my class."],
        ["W", "How was it?"],
        ["M", "It was great. I saw a big robot there."],
        ["W", "Wow. I want to go there, too."],
        ["M", "Then let's go together this Saturday."],
        ["ANN", "Number one."],
        ["W", "Sure. That sounds fun."],
        ["ANN", "Number two."],
        ["W", "Okay. What time should we meet?"],
        ["ANN", "Number three."],
        ["W", "No, I'm not. I'm fine."],
        ["ANN", "Number four."],
        ["W", "Sorry, I can't. I have a piano lesson on Saturday."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 3,
      clue: "Then let's go together this Saturday.",
      explanation:
        "이번 토요일에 같이 가자고 제안했으므로, 좋다고 하거나(①) 만날 시각을 묻거나(②) 이유를 대며 거절하는(④) 말은 이어질 수 있다. ③은 「~하니?」 하고 상태를 묻는 말에 대한 대답이라 어울리지 않는다. 따라서 답은 ③이다.",
      translation: [
        "W: 안녕, 톰. 어제 뭐 했어?",
        "M: 우리 반이랑 과학관에 갔어.",
        "W: 어땠어?",
        "M: 정말 좋았어. 거기서 큰 로봇을 봤어.",
        "W: 우와. 나도 가 보고 싶다.",
        "M: 그럼 이번 토요일에 같이 가자.",
        "① W: 좋아. 재미있겠다.",
        "② W: 그래. 몇 시에 만날까?",
        "③ W: 아니, 안 그래. 난 괜찮아.",
        "④ W: 미안, 못 가. 토요일에 피아노 수업이 있어.",
      ].join("\n"),
    },
    {
      order: 18,
      type: "이어질 응답",
      instruction: "대화를 듣고, 마지막 말에 이어질 응답으로 가장 알맞은 것을 고르시오.",
      lines: [
        ["W", "Jinsu, what's the weather like today?"],
        ["M", "It's cloudy now, but it will rain in the afternoon."],
        ["W", "Oh, really? I'm going to go to the park after school."],
        ["M", "You should take an umbrella."],
        ["W", "But I don't have one. My umbrella is broken."],
        ["M", "You can use my umbrella. I have two."],
        ["ANN", "Number one."],
        ["W", "I like sunny days."],
        ["ANN", "Number two."],
        ["W", "Thank you. You're so kind."],
        ["ANN", "Number three."],
        ["W", "It will rain in the afternoon."],
        ["ANN", "Number four."],
        ["W", "I'm going to the park."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 2,
      clue: "You can use my umbrella. I have two.",
      explanation:
        "우산이 고장 난 여자에게 남자가 자기 우산을 빌려주겠다고 했으므로, 고맙다고 하는 ②가 가장 알맞다. 따라서 답은 ②이다.",
      translation: [
        "W: 진수야, 오늘 날씨 어때?",
        "M: 지금은 흐린데 오후에 비가 올 거야.",
        "W: 아, 정말? 나 방과 후에 공원에 갈 건데.",
        "M: 우산을 가져가야 해.",
        "W: 그런데 나 우산이 없어. 내 우산은 고장 났어.",
        "M: 내 우산 써도 돼. 나 두 개 있어.",
        "① W: 나는 맑은 날이 좋아.",
        "② W: 고마워. 너 정말 친절하다.",
        "③ W: 오후에 비가 올 거야.",
        "④ W: 나는 공원에 갈 거야.",
      ].join("\n"),
    },
    {
      order: 19,
      type: "이어질 응답",
      instruction: "대화를 듣고, 마지막 말에 이어질 응답으로 가장 알맞은 것을 고르시오.",
      lines: [
        ["W", "Hojun, did you bring my storybook?"],
        ["M", "Oh, no! I forgot. I'm really sorry."],
        ["W", "That's okay. But I need it for my homework."],
        ["M", "I can bring it to your house after school."],
        ["W", "Really? Do you know where I live?"],
        ["M", "Yes. You live next to the flower shop, right?"],
        ["ANN", "Number one."],
        ["W", "I like flowers very much."],
        ["ANN", "Number two."],
        ["W", "No, I don't have homework."],
        ["ANN", "Number three."],
        ["W", "Sorry, I forgot your book."],
        ["ANN", "Number four."],
        ["W", "Yes, that's right. See you later."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 4,
      clue: "Yes. You live next to the flower shop, right?",
      explanation:
        "여자가 꽃집 옆에 사는 게 맞는지 물었으므로, 맞다며 이따 보자고 하는 ④가 가장 알맞다. 숙제에 책이 필요하다고 했으므로 ②는 틀리고, 책을 잊은 사람은 남자이므로 ③도 어색하다. 따라서 답은 ④이다.",
      translation: [
        "W: 호준아, 내 이야기책 가져왔어?",
        "M: 아, 이런! 잊어버렸어. 정말 미안해.",
        "W: 괜찮아. 그런데 숙제하는 데 그게 필요해.",
        "M: 방과 후에 너희 집에 가져다줄게.",
        "W: 정말? 우리 집이 어딘지 알아?",
        "M: 응. 너 꽃집 옆에 살지, 맞지?",
        "① W: 나는 꽃을 정말 좋아해.",
        "② W: 아니, 나 숙제 없어.",
        "③ W: 미안, 네 책을 잊어버렸어.",
        "④ W: 응, 맞아. 이따 봐.",
      ].join("\n"),
    },
    {
      order: 20,
      type: "이어질 응답",
      instruction: "대화를 듣고, 마지막 말에 이어질 응답으로 가장 알맞은 것을 고르시오.",
      lines: [
        ["M", "Eunbi, how was your winter vacation?"],
        ["W", "It was great. I went to Jeju-do with my family."],
        ["M", "Wow! What did you do there?"],
        ["W", "I rode a horse and climbed Hallasan."],
        ["M", "Was it hard to climb the mountain?"],
        ["W", "Yes, but the view was amazing. Did you go anywhere during the vacation?"],
        ["ANN", "Number one."],
        ["M", "Yes. I visited my uncle in Gangneung."],
        ["ANN", "Number two."],
        ["M", "Because I like the beach."],
        ["ANN", "Number three."],
        ["M", "I like riding horses."],
        ["ANN", "Number four."],
        ["M", "Hallasan is a very high mountain."],
      ],
      choices: ["①", "②", "③", "④"],
      answer: 1,
      clue: "Yes, but the view was amazing. Did you go anywhere during the vacation?",
      explanation:
        "방학 동안 어디 갔었는지 물었으므로, 강릉에 계신 삼촌 댁에 갔다고 답하는 ①이 가장 알맞다. ②는 이유를 말하는 대답이고, ③·④는 질문과 관계없는 말이다. 따라서 답은 ①이다.",
      translation: [
        "M: 은비야, 겨울 방학 어땠어?",
        "W: 정말 좋았어. 가족이랑 제주도에 갔어.",
        "M: 우와! 거기서 뭐 했어?",
        "W: 말을 타고 한라산에 올랐어.",
        "M: 산 오르기 힘들었어?",
        "W: 응, 그런데 경치가 정말 멋졌어. 너는 방학 동안 어디 갔었어?",
        "① M: 응. 강릉에 계신 삼촌 댁에 갔어.",
        "② M: 나는 바닷가를 좋아하거든.",
        "③ M: 나는 말 타는 걸 좋아해.",
        "④ M: 한라산은 아주 높은 산이야.",
      ].join("\n"),
    },
  ],
};
