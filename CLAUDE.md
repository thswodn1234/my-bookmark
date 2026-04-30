# My Bookmark — 크롬 확장 프로그램

웹페이지를 메모와 함께 저장하는 Manifest V3 크롬 확장. 크롬 기본 북마크와의 차별점은 **메모** — 페이지를 저장하는 이유를 기록하는 게 핵심 목적이다.

## 파일 구조

```
my-bookmark/
├── manifest.json       # MV3 설정, permissions: tabs + storage
├── popup.html          # UI 전체 (스타일 포함)
├── popup.js            # 모든 로직
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## 데이터 구조

`chrome.storage.local`에 저장:

```js
{
  folders:   [{ id: number(timestamp), name: string }],
  bookmarks: [{ id: number(timestamp), folderId: number, url: string, title: string, memo: string, savedAt: string }]
}
```

## UI 구조 — 3탭

### 저장 탭 (기본)
- 팝업 열면 현재 탭 자동 조회 → 파비콘 + 제목 + URL 미리보기
- 메모 입력 → 폴더 선택(드롭다운) → 저장하기
- 중복 URL이면 어느 폴더에 있는지 알려주고 confirm

### 목록 탭
- 전체 북마크 최신순, 폴더 태그 표시
- 실시간 검색 (제목/URL/메모)
- 각 아이템: 수정(메모 인라인 편집) / 이동(폴더 드롭다운) / 삭제
- 수정·이동 UI 열리면 액션 버튼 숨김, 닫히면 복원

### 폴더 탭
- 새 폴더 생성 (Enter 키 지원)
- 폴더 행 클릭 → 아코디언으로 북마크 목록 펼침 (› 화살표 회전)
- hover 시 수정/삭제 버튼 노출
- 이름 수정 인라인 (Enter 저장 / Esc 취소)

## 핵심 함수 관계

```
initSavePanel()         저장 탭 초기화 (현재 탭 조회 + 폴더 드롭다운)
renderList(query)       목록 탭 렌더링, 검색 필터 적용
createBookmarkEl(item, folder, onRefresh)
                        북마크 DOM 생성. onRefresh는 액션 후 호출할 콜백
                        — 목록 탭: () => renderList(query)
                        — 폴더 탭: () => renderFolderBookmarks(folder, container)
toggleEdit(id, memo, onRefresh)   메모 인라인 편집
toggleMove(id, onRefresh)         폴더 이동 드롭다운
deleteBookmark(id, onRefresh)     삭제
renderFolders()         폴더 탭 렌더링
renderFolderBookmarks(folder, container)  폴더 아코디언 내부 북마크 렌더링
```

## 중요 설계 결정

- **onRefresh 콜백 패턴**: 수정/이동/삭제 후 갱신 방법을 호출자가 결정. 목록 탭과 폴더 탭 모두에서 동작하게 하기 위해 도입.
- **XSS 방지**: 사용자 데이터(title, memo, folder name)는 전부 `textContent`로 삽입. `innerHTML`에 직접 넣지 않음.
- **URL 안전처리**: `safeUrl()`로 http/https만 허용, 그 외는 `#` 반환.
- **파비콘**: `https://www.google.com/s2/favicons?domain=...&sz=16` 사용. 실패 시 `onerror`로 숨김.

## 남은 개선 포인트 (우선순위 순)

1. **내보내기/가져오기** ✅ 완료 — 폴더 탭 하단 버튼. 합치기/덮어쓰기 선택 가능.
2. **마지막 폴더 기억** ✅ 완료 — `chrome.storage.local.lastFolderId`로 저장.
3. **검색 하이라이팅** ✅ 완료 — `highlight()` 함수로 DOM 직접 구성 (XSS 안전).
4. **북마크 정렬** — 현재 최신순 고정. 이름순/오래된순 옵션 추가 가능.
5. **메모 없음 표시** — 메모가 빈 북마크에 힌트 텍스트.
6. **폴더 필터** — 목록 탭에서 특정 폴더만 필터링.
7. **폴더 내 전체 링크 열기** — 한번에 새 탭으로.
8. **폴더 색상/이모지** — 시각적 구분.

## 크롬 로드 방법

`chrome://extensions/` → 개발자 모드 ON → "압축해제된 확장 프로그램 로드" → `my-bookmark/` 폴더 선택
