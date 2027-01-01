import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api , ApiError } from '@/api/client';
import { API_URL } from '@/api/http';
import type { StartQuizResponse , HelperKind, ReportReason, User } from '@/api/types';
import { GoldButton } from '@/components/GoldButton';
import { quizStore } from '@/quiz/store';
import { AdCancelledError, adsAvailable, showRewarded } from '@/ads/ads';
import { HelperBar } from '@/components/HelperBar';
import { usePaywall } from '@/economy/usePaywall';
import { askChoice } from '@/dialog';
import { FailedModal } from '@/components/FailedModal';
import { TimeWarning } from '@/components/TimeWarning';
import { answerCue, useCountdownCue, WARN_SECONDS } from '@/sound/cues';
import { playSfx } from '@/sound/sound';
import { retryUntilVerified } from '@/economy/retry';
import { useQuiz } from '@/quiz/useQuiz';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

export default function QuizScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const entry = quizStore.get(sessionId);
  useEffect(() => { if (!entry) router.replace('/'); }, [entry]);
  if (!entry) return null;
  return <Quiz start={entry.start} />;
}

function Quiz({ start }: { start: StartQuizResponse }) {
  const insets = useSafeAreaInsets();
  const quiz = useQuiz(start);
  const paywall = usePaywall();
  const [me, setMe] = useState<User | null>(null);
  const [helperError, setHelperError] = useState<string | null>(null);
  useEffect(() => { api.getMe().then(setMe).catch(() => {}); }, []);
  const costs = start.helperCosts ?? { hint: 20, skip: 30, reveal: 50 };
  const limits = start.limits ?? { hint: 3, skip: 1, reveal: 1 };

  const [reviveBusy, setReviveBusy] = useState(false);
  const [reviveError, setReviveError] = useState<string | null>(null);
  const [revived, setRevived] = useState(false);
  const reviveCost = start.reviveCost ?? 30;

  const doRevive = async (payWith: 'diamonds' | 'ad') => {
    setReviveBusy(true);
    setReviveError(null);
    try {
      const rewardId = payWith === 'ad' ? await showRewarded('revive', start.sessionId) : undefined;
      const user = await retryUntilVerified(() => quiz.revive(payWith, rewardId));
      if (user) setMe(user);
      setRevived(true);
    } catch (e) {
      if (!(e instanceof AdCancelledError)) setReviveError(e instanceof ApiError ? e.userMessage : strings.adFailed);
    } finally {
      setReviveBusy(false);
    }
  };

  const onHelper = async (kind: HelperKind) => {
    if (!me) return;
    setHelperError(null);
    quiz.pauseTimer();
    try {
      const user = await paywall.pay({
        cost: costs[kind], purpose: kind, ref: start.sessionId, balance: me.diamonds, tokens: me.freeHints,
        run: (payWith, rewardId) => quiz.applyHelper(kind, payWith, rewardId),
      });
      if (user) setMe(user);
    } catch (e) {
      if (e instanceof AdCancelledError) return;
      setHelperError(e instanceof ApiError ? e.userMessage : strings.adFailed);
    } finally {
      quiz.resumeTimer();
    }
  };
  const [reported, setReported] = useState<number | null>(null);
  const { question, state, feedback, selected } = quiz;
  const ticking = state === 'answering';
  useCountdownCue(quiz.secondsLeft, ticking);
  useEffect(() => {
    if (!feedback) return;
    answerCue(feedback.correct ? true : selected === null ? null : false);
    if ((feedback.reward?.diamonds ?? 0) > 0) setTimeout(() => playSfx('coin'), 350);
  }, [feedback]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (quiz.state === 'done' && quiz.result) {
      quizStore.setResult(start.sessionId, quiz.result);
      router.replace({ pathname: '/result', params: { sessionId: start.sessionId } });
    }
  }, [quiz.state, quiz.result, start.sessionId]);

  const answerStyle = (a: string) => {
    if (!feedback) {
      if (quiz.removed.includes(a)) return styles.answerRemoved;
      if (quiz.revealed === a) return styles.answerRevealed;
      return a === selected ? styles.answerSelected : null;
    }
    if (a === feedback.correctAnswer) return styles.answerCorrect;
    if (a === selected) return styles.answerWrong;
    return styles.answerDim;
  };

  const choose = async (a: string) => {
    const r = await quiz.choose(a);
    const won = r?.reward?.diamonds ?? 0;
    if (won > 0) setMe(m => (m ? { ...m, diamonds: m.diamonds + won } : m));
  };
  const topicBest = Math.max(start.topicBest ?? 0, quiz.bestStreak);

  // Ask first: the link is easy to tap by mistake. The player picks a reason or cancels.
  const report = () => {
    const id = question.id;
    const reasons: [string, ReportReason][] = [
      [strings.reportWrongAnswer, 'wrong_answer'],
      [strings.reportUnclear, 'unclear'],
      [strings.reportAnswerInQuestion, 'answer_in_question'],
    ];
    askChoice(strings.reportTitle, strings.reportBody, [
      ...reasons.map(([text]) => ({ text })),
      { text: strings.cancel, style: 'cancel' },
    ]).then((i) => {
      if (i === null || i >= reasons.length) return;
      setReported(id);
      api.reportQuestion(id, reasons[i][1]).catch(() => {});
    });
  };

  const headline = feedback
    ? feedback.correct ? strings.correct : selected === null ? strings.timeUp : strings.wrong
    : null;

  return (
    <View style={styles.root}>
    <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.header}>
        {quiz.endless ? (
          <>
            <Text style={styles.streak}>{`🔥 ${quiz.streak}`}</Text>
            <Text style={styles.progressText}>{strings.bestLabel(topicBest)}</Text>
          </>
        ) : (
          <>
            <Text style={styles.progressText}>{`${quiz.index + 1}/${quiz.total}`}</Text>
            {start.lives != null ? (
              <Text style={styles.hearts}>{'❤️'.repeat(quiz.lives) + '🤍'.repeat(Math.max(0, start.lives - quiz.lives))}</Text>
            ) : null}
          </>
        )}
        <View style={[styles.timer, quiz.secondsLeft <= 5 && styles.timerLow]}>
          <Text style={styles.timerText}>{quiz.secondsLeft}</Text>
        </View>
      </View>
      {!quiz.endless ? (
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${((quiz.index + (feedback ? 1 : 0)) / quiz.total) * 100}%` }]} />
        </View>
      ) : null}

      {start.reverse ? <Text style={styles.reverseBanner}>{strings.reverseBanner}</Text> : null}

      {question.imageUrl ? (
        <View style={styles.flagCard}>
          <Image source={{ uri: question.imageUrl.startsWith('/') ? `${API_URL}${question.imageUrl}` : question.imageUrl }} style={styles.flag} contentFit="contain" />
        </View>
      ) : null}

      <Text style={styles.question}>{question.text}</Text>

      <View style={styles.answers}>
        {question.answers.map(a => (
          <Pressable
            key={a}
            accessibilityRole="button"
            disabled={state !== 'answering' || quiz.removed.includes(a)}
            onPress={() => choose(a)}
            style={({ pressed }) => [styles.answer, answerStyle(a), pressed && styles.pressed]}
          >
            <Text style={styles.answerText}>{a}</Text>
          </Pressable>
        ))}
      </View>

      {!feedback ? (
        <HelperBar
          costs={costs}
          limits={limits}
          used={quiz.used}
          freeHints={me?.freeHints ?? 0}
          disabled={state !== 'answering' || !me}
          hintDisabled={question.answers.length < 4 || quiz.removed.length > 0 || quiz.revealed !== null}
          onPress={onHelper}
        />
      ) : null}
      {me ? <Text style={styles.balance}>{`💎 ${me.diamonds}`}</Text> : null}
      {helperError ? <Text style={styles.error}>{helperError}</Text> : null}
      {quiz.error ? <Text style={styles.error}>{quiz.error}</Text> : null}
      {paywall.modal}
      <FailedModal
        visible={state === 'failed'}
        canRevive={!revived}
        showAd={adsAvailable}
        reviveCost={reviveCost}
        balance={me?.diamonds ?? 0}
        busy={reviveBusy}
        error={reviveError}
        onAd={() => doRevive('ad')}
        onDiamonds={() => doRevive('diamonds')}
        onGiveUp={quiz.giveUp}
      />

      {feedback ? (
        <View style={styles.feedback}>
          <Text style={[styles.headline, { color: feedback.correct ? colors.success : colors.error }]}>{headline}</Text>
          {feedback.reward ? (
            <View style={styles.rewardCard}>
              <Text style={styles.rewardText}>{strings.streakReward(quiz.streak, feedback.reward.diamonds, feedback.reward.xp)}</Text>
              {feedback.reward.diamonds === 0 ? <Text style={styles.explanation}>{strings.streakCapReached}</Text> : null}
            </View>
          ) : null}
          {feedback.explanation ? <Text style={styles.explanation}>{feedback.explanation}</Text> : null}
          <GoldButton
            title={!quiz.endless && quiz.index === quiz.total - 1 ? strings.finish : strings.next}
            onPress={quiz.next}
            disabled={state !== 'feedback'}
          />
          <Pressable onPress={report} disabled={reported === question.id} hitSlop={8}>
            <Text style={styles.report}>{reported === question.id ? strings.reported : strings.report}</Text>
          </Pressable>
        </View>
      ) : null}
      {quiz.endless && (state === 'answering' || state === 'feedback') ? (
        <GoldButton variant="outline" title={strings.endGame} onPress={quiz.endGame} />
      ) : null}
    </ScrollView>
    <TimeWarning active={ticking && quiz.secondsLeft <= WARN_SECONDS} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  screen: { flexGrow: 1, paddingHorizontal: 18, gap: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hearts: { fontSize: 16, letterSpacing: 2 },
  reverseBanner: {
    fontFamily: fonts.black, fontSize: 18, color: colors.navy, textAlign: 'center', backgroundColor: colors.goldLight,
    borderRadius: radius.md, paddingVertical: 6, overflow: 'hidden',
  },
  streak: { fontFamily: fonts.black, fontSize: 22, color: colors.goldLight },
  rewardCard: {
    borderRadius: radius.md, borderWidth: 2, borderColor: colors.goldLight, backgroundColor: 'rgba(245,158,11,0.2)',
    padding: 10, gap: 4,
  },
  rewardText: { fontFamily: fonts.black, fontSize: 18, color: colors.goldLight, textAlign: 'center' },
  progressText: { fontFamily: fonts.bold, fontSize: 16, color: colors.textMuted },
  timer: {
    width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: colors.goldBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  timerLow: { borderColor: colors.error },
  timerText: { fontFamily: fonts.black, fontSize: 20, color: colors.goldLight },
  progressBar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: colors.goldDark },
  flagCard: { backgroundColor: colors.white, borderRadius: radius.md, padding: 12, alignSelf: 'center' },
  flag: { width: 220, height: 140 },
  question: { fontFamily: fonts.black, fontSize: 24, color: colors.white, textAlign: 'center', lineHeight: 34, marginVertical: 8 },
  answers: { gap: 10 },
  answer: {
    paddingVertical: 16, paddingHorizontal: 18, borderRadius: radius.md,
    borderWidth: 2, borderColor: 'rgba(251,191,36,0.35)', backgroundColor: 'rgba(30,58,138,0.55)',
  },
  answerText: { fontFamily: fonts.bold, fontSize: 18, color: colors.goldLight, textAlign: 'center' },
  answerSelected: { borderColor: colors.goldLight },
  answerCorrect: { backgroundColor: 'rgba(34,197,94,0.35)', borderColor: colors.success },
  answerWrong: { backgroundColor: 'rgba(239,68,68,0.35)', borderColor: colors.error },
  answerDim: { opacity: 0.5 },
  answerRemoved: { opacity: 0.2 },
  answerRevealed: { borderColor: colors.goldLight, borderWidth: 3, backgroundColor: 'rgba(245,158,11,0.3)' },
  balance: { fontFamily: fonts.bold, fontSize: 14, color: colors.goldBorder, textAlign: 'center' },
  pressed: { transform: [{ scale: 0.98 }] },
  feedback: { gap: 12, alignItems: 'stretch' },
  headline: { fontFamily: fonts.black, fontSize: 22, textAlign: 'center' },
  explanation: { fontFamily: fonts.regular, fontSize: 15, color: colors.textMuted, textAlign: 'center' },
  report: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, textAlign: 'center', textDecorationLine: 'underline' },
  error: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
});
