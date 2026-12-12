"use strict";

const BOARD_SIZE = 15;
const WIN_LENGTH = 5;
const CELL_COUNT = BOARD_SIZE * BOARD_SIZE;
const AI_DELAY = 120;
const DEFENSE_WEIGHT = 1.1;

const direction = [
    [0, 1], [1, 1], [1, 0], [1, -1],
    [0, -1], [-1, -1], [-1, 0], [-1, 1]
];
const winDirections = [[1, 0], [0, 1], [1, 1], [1, -1]];
const STAR_POINTS = [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]];

const PieceMode = { None: 0, Black: 1, White: 2 };
const SingleTypes = {
    WP: 0, OXP: 1, WXP: 2, OXXP: 3, WXXP: 4, OXXXP: 5, WXXXP: 6, OXXXXP: 7, WXXXXP: 8, WOOP: 9, WOP: 10, OP: 11, WXOP: 12, OXOP: 13, WXXOP: 14, OXXOP: 15, WXXXOP: 16, OXOXP: 17
};
const Categorys = {
    MakeKill: 0, AliveFour: 1, LongFive: 2, RushFour: 3, AliveThree: 4, SleepThree: 5, AliveTwo: 6, JumpTwo: 7, MiddleTwo: 8, SideTwo: 9, SleepTwo: 10, AliveOne: 11, SleepOne: 12, ThreeThree: 13, FourThree: 14, FourFour: 15
};

const boardContainer = document.getElementById("gobang");
const statusElement = document.getElementById("gobang-status");
const restartButton = document.getElementById("gobang-restart");

const canvas = document.createElement("canvas");
canvas.setAttribute("aria-label", "五子棋棋盘");
boardContainer.appendChild(canvas);
const context = canvas.getContext("2d");

let chessMap = [];
let moveHistory = [];
let currentPlayer = PieceMode.Black;
let gameOver = false;
let winner = PieceMode.None;
let winningLine = [];
let lastMove = null;
let metrics = { width: 0, height: 0, cellSize: 0, originX: 0, originY: 0, pieceRadius: 0 };
let aiTimer = 0;
let layoutQueued = false;
let resizeObserver = null;

createEmptyBoard();
bindEvents();
layoutCanvas();
updateStatus();

/* ---------- 初始化与布局 ---------- */

function bindEvents() {
    canvas.addEventListener("click", handleCanvasClick);
    restartButton.addEventListener("click", newGame);
    window.addEventListener("resize", scheduleLayout);

    if (typeof ResizeObserver === "function") {
        resizeObserver = new ResizeObserver(scheduleLayout);
        resizeObserver.observe(boardContainer);
    }
}

function createEmptyBoard() {
    chessMap = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(PieceMode.None));
}

function newGame() {
    if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = 0;
    }

    createEmptyBoard();
    moveHistory = [];
    currentPlayer = PieceMode.Black;
    gameOver = false;
    winner = PieceMode.None;
    winningLine = [];
    lastMove = null;

    updateStatus();
    drawAll();
}

function scheduleLayout() {
    if (layoutQueued) {
        return;
    }

    layoutQueued = true;
    requestAnimationFrame(() => {
        layoutQueued = false;
        layoutCanvas();
    });
}

function layoutCanvas() {
    const width = Math.max(1, boardContainer.clientWidth);
    const height = Math.max(1, boardContainer.clientHeight);
    const available = Math.min(width, height);
    const cellSize = available / (BOARD_SIZE + 1);
    const gridSpan = cellSize * (BOARD_SIZE - 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);

    metrics = {
        width,
        height,
        cellSize,
        originX: (width - gridSpan) / 2,
        originY: (height - gridSpan) / 2,
        pieceRadius: cellSize * 0.42
    };

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawAll();
}

/* ---------- 绘制 ---------- */

function drawAll() {
    if (metrics.width <= 0 || metrics.height <= 0) {
        return;
    }

    context.clearRect(0, 0, metrics.width, metrics.height);
    drawBoardBackground();
    drawGrid();
    drawStarPoints();
    drawPieces();
    drawLastMove();
    drawWinningLine();
}

function drawBoardBackground() {
    const { cellSize, originX, originY } = metrics;
    const gridSpan = cellSize * (BOARD_SIZE - 1);
    const padding = cellSize * 0.55;

    context.fillStyle = "#fdea7b";
    context.fillRect(originX - padding, originY - padding, gridSpan + padding * 2, gridSpan + padding * 2);

    context.strokeStyle = "#c9b24a";
    context.lineWidth = 1;
    context.strokeRect(
        originX - padding + 0.5,
        originY - padding + 0.5,
        gridSpan + padding * 2 - 1,
        gridSpan + padding * 2 - 1
    );
}

function drawGrid() {
    const { cellSize, originX, originY } = metrics;
    const gridSpan = cellSize * (BOARD_SIZE - 1);

    context.beginPath();
    context.strokeStyle = "#5c4a1c";
    context.lineWidth = 1;

    for (let i = 0; i < BOARD_SIZE; i++) {
        const offset = i * cellSize;
        context.moveTo(originX + offset, originY);
        context.lineTo(originX + offset, originY + gridSpan);
        context.moveTo(originX, originY + offset);
        context.lineTo(originX + gridSpan, originY + offset);
    }

    context.stroke();
}

function drawStarPoints() {
    const { cellSize, originX, originY } = metrics;
    const radius = Math.max(2, cellSize * 0.08);

    context.fillStyle = "#5c4a1c";
    for (const [x, y] of STAR_POINTS) {
        context.beginPath();
        context.arc(originX + x * cellSize, originY + y * cellSize, radius, 0, Math.PI * 2);
        context.fill();
    }
}

function drawPieces() {
    for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
            if (chessMap[x][y] !== PieceMode.None) {
                drawPiece(x, y, chessMap[x][y]);
            }
        }
    }
}

function drawPiece(x, y, player) {
    const { cellSize, originX, originY, pieceRadius } = metrics;
    const cx = originX + x * cellSize;
    const cy = originY + y * cellSize;
    const gradient = context.createRadialGradient(
        cx - pieceRadius * 0.35,
        cy - pieceRadius * 0.35,
        pieceRadius * 0.15,
        cx,
        cy,
        pieceRadius
    );

    if (player === PieceMode.Black) {
        gradient.addColorStop(0, "#666");
        gradient.addColorStop(1, "#000");
    } else {
        gradient.addColorStop(0, "#fff");
        gradient.addColorStop(1, "#c8c8c8");
    }

    context.beginPath();
    context.arc(cx, cy, pieceRadius, 0, Math.PI * 2);
    context.fillStyle = gradient;
    context.fill();
    context.lineWidth = Math.max(1, pieceRadius * 0.06);
    context.strokeStyle = player === PieceMode.Black ? "rgba(0, 0, 0, 0.45)" : "rgba(120, 120, 120, 0.45)";
    context.stroke();
}

function drawLastMove() {
    if (!lastMove) {
        return;
    }

    const { cellSize, originX, originY, pieceRadius } = metrics;
    const cx = originX + lastMove.x * cellSize;
    const cy = originY + lastMove.y * cellSize;

    context.beginPath();
    context.arc(cx, cy, Math.max(2, pieceRadius * 0.18), 0, Math.PI * 2);
    context.fillStyle = "#e53935";
    context.fill();
}

function drawWinningLine() {
    if (winningLine.length === 0) {
        return;
    }

    const { cellSize, originX, originY } = metrics;
    const first = winningLine[0];
    const last = winningLine[winningLine.length - 1];

    context.beginPath();
    context.moveTo(originX + first.x * cellSize, originY + first.y * cellSize);
    context.lineTo(originX + last.x * cellSize, originY + last.y * cellSize);
    context.strokeStyle = "rgba(229, 57, 53, 0.75)";
    context.lineWidth = Math.max(3, cellSize * 0.1);
    context.lineCap = "round";
    context.stroke();
}

/* ---------- 对局流程 ---------- */

function handleCanvasClick(event) {
    if (gameOver || currentPlayer !== PieceMode.Black) {
        return;
    }

    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const col = Math.round((x - metrics.originX) / metrics.cellSize);
    const row = Math.round((y - metrics.originY) / metrics.cellSize);

    if (!inBounds(col, row) || chessMap[col][row] !== PieceMode.None) {
        return;
    }

    placeMove(col, row, PieceMode.Black);
}

function placeMove(x, y, player) {
    if (gameOver || player !== currentPlayer) {
        return false;
    }

    if (!inBounds(x, y) || chessMap[x][y] !== PieceMode.None) {
        return false;
    }

    chessMap[x][y] = player;
    moveHistory.push({ x, y, player });
    lastMove = { x, y, player };

    const line = findWinningLine(x, y, player);
    if (line) {
        winningLine = line;
        winner = player;
        gameOver = true;
        drawAll();
        updateStatus();
        return true;
    }

    if (moveHistory.length === CELL_COUNT) {
        winningLine = [];
        winner = PieceMode.None;
        gameOver = true;
        drawAll();
        updateStatus();
        return true;
    }

    currentPlayer = player === PieceMode.Black ? PieceMode.White : PieceMode.Black;
    drawAll();
    updateStatus();

    if (currentPlayer === PieceMode.White) {
        scheduleAI();
    }

    return true;
}

function updateStatus() {
    if (gameOver) {
        if (winner === PieceMode.None) {
            statusElement.textContent = "平局";
        } else if (winner === PieceMode.Black) {
            statusElement.textContent = "黑棋获胜！";
        } else {
            statusElement.textContent = "白棋获胜！";
        }
        statusElement.dataset.state = "over";
        return;
    }

    statusElement.textContent = currentPlayer === PieceMode.Black ? "你的回合（黑棋）" : "电脑思考中…";
    statusElement.dataset.state = "playing";
}

function inBounds(x, y) {
    return x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;
}

function findWinningLine(x, y, player) {
    for (const [dx, dy] of winDirections) {
        const line = [{ x, y }];

        for (const sign of [-1, 1]) {
            let nx = x + dx * sign;
            let ny = y + dy * sign;

            while (inBounds(nx, ny) && chessMap[nx][ny] === player) {
                if (sign < 0) {
                    line.unshift({ x: nx, y: ny });
                } else {
                    line.push({ x: nx, y: ny });
                }
                nx += dx * sign;
                ny += dy * sign;
            }
        }

        if (line.length >= WIN_LENGTH) {
            return line;
        }
    }

    return null;
}

/* ---------- AI ---------- */

function scheduleAI() {
    if (aiTimer) {
        return;
    }

    aiTimer = window.setTimeout(() => {
        aiTimer = 0;

        if (gameOver || currentPlayer !== PieceMode.White) {
            return;
        }

        aiPlay();
    }, AI_DELAY);
}

function aiPlay() {
    if (gameOver || currentPlayer !== PieceMode.White) {
        return;
    }

    const candidates = getCandidates();
    if (candidates.length === 0) {
        return;
    }

    // 1. 自己能成五，直接赢
    let winningMoves = candidates.filter(({ x, y }) => isWinningMove(x, y, PieceMode.White));
    if (winningMoves.length > 0) {
        const move = pickRandom(winningMoves);
        placeMove(move.x, move.y, PieceMode.White);
        return;
    }

    // 2. 对方下一步能成五，必须堵
    let blockingMoves = candidates.filter(({ x, y }) => isWinningMove(x, y, PieceMode.Black));
    if (blockingMoves.length > 0) {
        const move = pickRandom(blockingMoves);
        placeMove(move.x, move.y, PieceMode.White);
        return;
    }

    // 3. 其余情况沿用原有的棋型评分，只计算已有棋子附近的候选点
    let bestScore = -Infinity;
    let bestMoves = [];

    for (const { x, y } of candidates) {
        const attack = WeightedCalculation(typesConvert(roundErgodic(x, y, PieceMode.White)));
        const defend = WeightedCalculation(typesConvert(roundErgodic(x, y, PieceMode.Black))) * DEFENSE_WEIGHT;
        const score = attack + defend;

        if (score > bestScore) {
            bestScore = score;
            bestMoves = [{ x, y }];
        } else if (score === bestScore) {
            bestMoves.push({ x, y });
        }
    }

    if (bestMoves.length === 0) {
        bestMoves = candidates;
    }

    const move = pickRandom(bestMoves);
    placeMove(move.x, move.y, PieceMode.White);
}

function getCandidates() {
    const candidates = [];
    let hasStone = false;

    outer:
    for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
            if (chessMap[x][y] !== PieceMode.None) {
                hasStone = true;
                break outer;
            }
        }
    }

    if (!hasStone) {
        const center = Math.floor(BOARD_SIZE / 2);
        return [{ x: center, y: center }];
    }

    for (let x = 0; x < BOARD_SIZE; x++) {
        for (let y = 0; y < BOARD_SIZE; y++) {
            if (chessMap[x][y] === PieceMode.None && hasNeighbor(x, y, 2)) {
                candidates.push({ x, y });
            }
        }
    }

    if (candidates.length === 0) {
        for (let x = 0; x < BOARD_SIZE; x++) {
            for (let y = 0; y < BOARD_SIZE; y++) {
                if (chessMap[x][y] === PieceMode.None) {
                    candidates.push({ x, y });
                }
            }
        }
    }

    return candidates;
}

function hasNeighbor(x, y, radius) {
    for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = -radius; dy <= radius; dy++) {
            if (dx === 0 && dy === 0) {
                continue;
            }

            const nx = x + dx;
            const ny = y + dy;
            if (inBounds(nx, ny) && chessMap[nx][ny] !== PieceMode.None) {
                return true;
            }
        }
    }

    return false;
}

function isWinningMove(x, y, player) {
    chessMap[x][y] = player;
    const line = findWinningLine(x, y, player);
    chessMap[x][y] = PieceMode.None;
    return line !== null;
}

function pickRandom(items) {
    return items[Math.floor(Math.random() * items.length)];
}

/* ---------- 棋型识别与评分（沿用原有逻辑） ---------- */

function roundErgodic(x, y, pm) {
    var roundType = [0, 0, 0, 0, 0, 0, 0, 0];

    for (var m = 0; m < 8; m++) {
        if (roundType[m] == 0) {
            for (var n = 1; n <= WIN_LENGTH; n++) {
                var px = x + n * direction[m][0];
                var py = y + n * direction[m][1];

                if (px < BOARD_SIZE && px >= 0 && py < BOARD_SIZE && py >= 0) {
                    if (roundType[m] == SingleTypes.OXOXP) {
                        if (chessMap[px][py] != PieceMode.None)
                            roundType[m] = SingleTypes.OXP;
                        break;
                    }

                    if (roundType[m] == SingleTypes.OXP) {
                        if (chessMap[px][py] == pm) {
                            roundType[m] = SingleTypes.OXOXP;
                            continue;
                        }
                        break;
                    }

                    if (roundType[m] == SingleTypes.OP) {
                        if (chessMap[px][py] != pm && chessMap[px][py] != PieceMode.None)
                            roundType[m] = SingleTypes.WOOP;
                        break;
                    }

                    if (roundType[m] == SingleTypes.WXXXOP && chessMap[px][py] == PieceMode.None) {
                        roundType[m] = SingleTypes.OP;
                        break;
                    }
                    else if (chessMap[px][py] == PieceMode.None && n == 1) {
                        roundType[m] = SingleTypes.WOP;
                    }
                    else if (chessMap[px][py] == pm) {
                        roundType[m] += 2;
                    }
                    else if (chessMap[px][py] == PieceMode.None && roundType[m] >= SingleTypes.WOOP) {
                        roundType[m] += 1;
                        if (roundType[m] == SingleTypes.OP)
                            continue;
                        break;
                    }
                    else if (chessMap[px][py] == PieceMode.None && roundType[m] != 0 && roundType[m] < SingleTypes.WOOP) {
                        roundType[m] -= 1;
                        if (roundType[m] == SingleTypes.OXP)
                            continue;
                        break;
                    }
                    else
                        break;
                }
            }
        }
    }

    return roundType;
}

function typesConvert(types) {
    var categorys = [];
    for (var i = 0; i < Object.keys(Categorys).length; i++) {
        categorys[i] = 0;
    }
    for (var i = 0; i < 4; i++) {
        /* 眠一：WXPO */
        // WXPO
        if ((types[i] == SingleTypes.WXP && types[i + 4] == SingleTypes.OP) || (types[i] == SingleTypes.OP && types[i + 4] == SingleTypes.WXP))
            categorys[Categorys.SleepOne] += 1;
        /* 活一：OXPM */
        // OXPM
        else if ((types[i] == SingleTypes.OXP && (types[i + 4] >= SingleTypes.WOOP && types[i + 4] <= SingleTypes.OP)) || ((types[i] >= SingleTypes.WOOP && types[i] <= SingleTypes.OP) && types[i + 4] == SingleTypes.OXP))
            categorys[Categorys.AliveOne] += 1;
        /* 眠二：WXPXO WPXXO WXXPO WXXPOOW WXXOPOW*/
        // WPXXO
        else if ((types[i] == SingleTypes.WP && types[i + 4] == SingleTypes.OXXP) || (types[i] == SingleTypes.OXXP && types[i + 4] == SingleTypes.WP))
            categorys[Categorys.SleepTwo] += 1;
        // WXPXO
        else if ((types[i] == SingleTypes.WXP && types[i + 4] == SingleTypes.OXP) || (types[i] == SingleTypes.OXP && types[i + 4] == SingleTypes.WXP))
            categorys[Categorys.SleepTwo] += 1;
        // WXXPO
        else if ((types[i] == SingleTypes.WXXP && types[i + 4] == SingleTypes.OP) || (types[i] == SingleTypes.OP && types[i + 4] == SingleTypes.WXXP))
            categorys[Categorys.SleepTwo] += 1;
        // WXXPOOW
        else if ((types[i] == SingleTypes.WXXP && types[i + 4] == SingleTypes.WOOP) || (types[i] == SingleTypes.WOOP && types[i + 4] == SingleTypes.WXXP))
            categorys[Categorys.SleepTwo] += 1;
        // WXXOPOW
        else if ((types[i] == SingleTypes.WXXOP && types[i + 4] == SingleTypes.WOP) || (types[i] == SingleTypes.WOP && types[i + 4] == SingleTypes.WXXOP))
            categorys[Categorys.SleepTwo] += 1;
        /* 活二：OXXPM OXPXO */
        // OXPXO
        else if (types[i] == SingleTypes.OXP && types[i + 4] == SingleTypes.OXP)
            categorys[Categorys.AliveTwo] += 1;
        // OXXPM
        else if ((types[i] == SingleTypes.OXXP && (types[i + 4] >= SingleTypes.WOOP && types[i + 4] <= SingleTypes.OP)) || ((types[i] >= SingleTypes.WOOP && types[i] <= SingleTypes.OP) && types[i + 4] == SingleTypes.OXXP))
            categorys[Categorys.AliveTwo] += 1;
        /* 跳二: OXOXPM */
        // OXOXPM
        else if ((types[i] == SingleTypes.OXOXP && (types[i + 4] >= SingleTypes.WOOP && types[i + 4] <= SingleTypes.OP)) || ((types[i] >= SingleTypes.WOOP && types[i] <= SingleTypes.OP) && types[i + 4] == SingleTypes.OXOXP))
            categorys[Categorys.JumpTwo] += 1;
        /* 中二：OXOPXO */
        // OXOPXO
        else if ((types[i] == SingleTypes.OXOP && types[i + 4] == SingleTypes.OXP) || (types[i] == SingleTypes.OXP && types[i + 4] == SingleTypes.OXOP))
            categorys[Categorys.MiddleTwo] += 1;
        /* 边二：OXXOPM */
        // OXXOPO
        else if ((types[i] == SingleTypes.OXXOP && (types[i + 4] >= SingleTypes.WOOP && types[i + 4] <= SingleTypes.OP)) || ((types[i] >= SingleTypes.WOOP && types[i] <= SingleTypes.OP) && types[i + 4] == SingleTypes.OXXOP))
            categorys[Categorys.SideTwo] += 1;
        /* 眠三：WXXPXO WXPXXO WXXXPM WXXXOPW */
        // WXXPXO
        else if ((types[i] == SingleTypes.WXXP && types[i + 4] == SingleTypes.OXP) || (types[i] == SingleTypes.OXP && types[i + 4] == SingleTypes.WXXP))
            categorys[Categorys.SleepThree] += 1;
        // WXPXXO
        else if ((types[i] == SingleTypes.WXP && types[i + 4] == SingleTypes.OXXP) || (types[i] == SingleTypes.OXXP && types[i + 4] == SingleTypes.WXP))
            categorys[Categorys.SleepThree] += 1;
        // WXXXPM
        else if ((types[i] == SingleTypes.WXXXP && (types[i + 4] >= SingleTypes.WOOP && types[i + 4] <= SingleTypes.OP)) || ((types[i] >= SingleTypes.WOOP && types[i] <= SingleTypes.OP) && types[i + 4] == SingleTypes.WXXXP))
            categorys[Categorys.SleepThree] += 1;
        // WXXXOPA
        else if (types[i] == SingleTypes.WXXXOP || types[i + 4] == SingleTypes.WXXXOP)
            categorys[Categorys.SleepThree] += 1;
        /* 活三：OXXXPM OXXPXO */
        // OXXPXO
        else if ((types[i] == SingleTypes.OXXP && types[i + 4] == SingleTypes.OXP) || (types[i] == SingleTypes.OXP && types[i + 4] == SingleTypes.OXXP))
            categorys[Categorys.AliveThree] += 1;
        // OXXXPM
        else if ((types[i] == SingleTypes.OXXXP && (types[i + 4] >= SingleTypes.WOOP && types[i + 4] <= SingleTypes.OP)) || ((types[i] >= SingleTypes.WOOP && types[i] <= SingleTypes.OP) && types[i + 4] == SingleTypes.OXXXP))
            categorys[Categorys.AliveThree] += 1;
        /* 冲四：WXXXXPA WXXXPXO WXXPXXO WXXXPXW OXXPXXO OXXXPXO */
        // WXXXXPA
        else if (types[i] == SingleTypes.WXXXXP || types[i + 4] == SingleTypes.WXXXXP)
            categorys[Categorys.RushFour] += 1;
        // WXXPXXO
        else if ((types[i] == SingleTypes.WXXP && types[i + 4] == SingleTypes.OXXP) || (types[i] == SingleTypes.OXXP && types[i + 4] == SingleTypes.WXXP))
            categorys[Categorys.RushFour] += 1;
        // WXXXPXO
        else if ((types[i] == SingleTypes.WXXXP && types[i + 4] == SingleTypes.OXP) || (types[i] == SingleTypes.OXP && types[i + 4] == SingleTypes.WXXXP))
            categorys[Categorys.RushFour] += 1;
        // OXXXPXW
        else if ((types[i] == SingleTypes.WXP && types[i + 4] == SingleTypes.OXXXP) || (types[i] == SingleTypes.OXXXP && types[i + 4] == SingleTypes.WXP))
            categorys[Categorys.RushFour] += 1;
        // WXXXPXW
        else if ((types[i] == SingleTypes.WXP && types[i + 4] == SingleTypes.WXXXP) || (types[i] == SingleTypes.WXXXP && types[i + 4] == SingleTypes.WXP))
            categorys[Categorys.RushFour] += 1;
        // OXXPXXO
        else if (types[i] == SingleTypes.OXXP && types[i + 4] == SingleTypes.OXXP)
            categorys[Categorys.RushFour] += 1;
        // OXXXPXO
        else if ((types[i] == SingleTypes.OXP && types[i + 4] == SingleTypes.OXXXP) || (types[i] == SingleTypes.OXXXP && types[i + 4] == SingleTypes.OXP))
            categorys[Categorys.RushFour] += 1;
        /* 长五：WXXPXXXO WXXPXXXW OXXPXXXW WXXXXPXO WXXXXPXW */
        // WXXPXXXO
        else if ((types[i] == SingleTypes.OXXXP && types[i + 4] == SingleTypes.WXXP) || (types[i] == SingleTypes.WXXP && types[i + 4] == SingleTypes.OXXXP))
            categorys[Categorys.LongFive] += 1;
        // WXXPXXXW
        else if ((types[i] == SingleTypes.WXXP && types[i + 4] == SingleTypes.WXXXP) || (types[i] == SingleTypes.WXXXP && types[i + 4] == SingleTypes.WXXP))
            categorys[Categorys.LongFive] += 1;
        // OXXPXXXW
        else if ((types[i] == SingleTypes.OXXP && types[i + 4] == SingleTypes.WXXXP) || (types[i] == SingleTypes.WXXXP && types[i + 4] == SingleTypes.OXXP))
            categorys[Categorys.LongFive] += 1;
        // WXXXXPXO
        else if ((types[i] == SingleTypes.WXXXXP && types[i + 4] == SingleTypes.OXP) || (types[i] == SingleTypes.OXP && types[i + 4] == SingleTypes.WXXXXP))
            categorys[Categorys.LongFive] += 1;
        // WXXXXPXW
        else if ((types[i] == SingleTypes.WXXXXP && types[i + 4] == SingleTypes.WXP) || (types[i] == SingleTypes.WXP && types[i + 4] == SingleTypes.WXXXXP))
            categorys[Categorys.LongFive] += 1;
        /* 活四：OXXXXPA */
        else if (types[i] == SingleTypes.OXXXXP || types[i + 4] == SingleTypes.OXXXXP)
            categorys[Categorys.AliveFour] += 1;
    }
    /* 三三 */
    if (categorys[Categorys.AliveTwo] + categorys[Categorys.JumpTwo] + categorys[Categorys.MiddleTwo] + categorys[Categorys.SideTwo] > 1)
        categorys[Categorys.ThreeThree] += 1;
    /* 四四 */
    else if (categorys[Categorys.SleepThree] > 1)
        categorys[Categorys.FourFour] += 1;
    /* 四三 */
    else if (categorys[Categorys.SleepThree] + categorys[Categorys.AliveTwo] + categorys[Categorys.JumpTwo] + categorys[Categorys.MiddleTwo] + categorys[Categorys.SideTwo] > 1)
        categorys[Categorys.FourThree] += 1;

    return categorys;
}

function WeightedCalculation(categorys) {
    var weight = 0;

    weight += categorys[Categorys.SleepOne] * 1;
    weight += categorys[Categorys.AliveOne] * 5;
    weight += categorys[Categorys.SleepTwo] * 10;
    weight += (categorys[Categorys.AliveTwo] + categorys[Categorys.JumpTwo] + categorys[Categorys.MiddleTwo] + categorys[Categorys.SideTwo]) * 15;
    weight += categorys[Categorys.SleepThree] * 160;
    weight += (categorys[Categorys.ThreeThree] + categorys[Categorys.FourFour] + categorys[Categorys.FourThree]) * 120;
    weight += categorys[Categorys.AliveThree] * 200;
    weight += categorys[Categorys.RushFour] * 1000;
    weight += categorys[Categorys.LongFive] * 1000;
    weight += categorys[Categorys.AliveFour] * 1000;

    return weight;
}
