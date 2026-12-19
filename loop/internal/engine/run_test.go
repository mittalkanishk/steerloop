package engine_test

import (
	"context"
	"log/slog"
	"os"
	"testing"
	"time"

	"github.com/cloudwego/eino/components/model"
	"github.com/cloudwego/eino/schema"
	"github.com/joho/godotenv"
	"github.com/mittalkanishk/steerloop/internal/mockllm/scripts"
	"github.com/mittalkanishk/steerloop/internal/provider"
	"github.com/mittalkanishk/steerloop/loop"
	config "github.com/mittalkanishk/steerloop/loop"
	mockToolExec "github.com/mittalkanishk/steerloop/loop/_mocks"
	"github.com/mittalkanishk/steerloop/loop/event"
	"github.com/mittalkanishk/steerloop/loop/internal/audit"
	"github.com/mittalkanishk/steerloop/loop/internal/control"
	"github.com/mittalkanishk/steerloop/loop/internal/defaults"
	"github.com/mittalkanishk/steerloop/loop/internal/dispatch"
	dispatcher "github.com/mittalkanishk/steerloop/loop/internal/dispatch"
	"github.com/mittalkanishk/steerloop/loop/internal/emitter"
	"github.com/mittalkanishk/steerloop/loop/internal/engine"
	"github.com/mittalkanishk/steerloop/loop/internal/modelcall"
	modelcaller "github.com/mittalkanishk/steerloop/loop/internal/modelcall"
	"github.com/mittalkanishk/steerloop/loop/internal/reflection"
	"github.com/mittalkanishk/steerloop/loop/internal/state"
	runState "github.com/mittalkanishk/steerloop/loop/internal/state"
	stopPolicy "github.com/mittalkanishk/steerloop/loop/internal/stopping_policy"
	"github.com/mittalkanishk/steerloop/loop/internal/transcript"
	"github.com/mittalkanishk/steerloop/loop/pause"
	"github.com/stretchr/testify/suite"
	"go.uber.org/zap/zaptest/observer"
)

// Before writing anything, answer this: Run is a method on Engine,
// which lives in an internal package and needs 16 dependencies.
// Will the test call Run directly, or reach it another away.

// With the real caller, dispatcher, state and emitter it's an integration test of the engine. With the the live Anthropic model it's closer to an end to end test. 
// To note - claude says we can't mock the state, emitter, audit , transcript and finish. 

type EngineRunTestSuite struct {
	suite.Suite
	Model            model.ToolCallingChatModel
	modelCaller      *modelcaller.Caller
	ToolDispatcher   *dispatcher.Dispatcher
	HistoryCompactor *HistoryCompactor
	Inbox            *control.Inbox
	runState         *state.Run
	logger           *slog.Logger
	emitterSink      *Sink
	loggerObserver   *observer.ObservedLogs

	// policy - they decide what the engine does next
	StopPolicy engine.StopPolicy
	Reviewer   engine.Reviewer

	// Record - details about a run , do not change it.
	Auditor    *audit.Recorder
	Transcript *transcript.Logger
}

// before any of the tests are invoked.
func (s *EngineRunTestSuite) SetupSuite() {

	loopConfig := config.DefaultConfig()

	err := godotenv.Load(".env")
	s.Require().NoError(err)

	s.logger = slog.New(slog.NewTextHandler(os.Stderr, nil)) // we can't use hassle-go because this repo is opensource.

	anthropicModel, err := provider.Build(context.Background(), "anthropic:claude-opus-5-5", provider.Options{Getenv: os.Getenv})
	s.Require().NoError(err)

	s.emitterSink = &Sink{}

	s.Model = anthropicModel.Chat // real live model we could also use a scripted model to save api credits...

	s.runState = buildRunState()

	s.modelCaller = buildModelCaller(s.runState, s.logger, loopConfig)

	s.ToolDispatcher = s.buildToolDispatcher(s.runState, s.emitterSink, s.Model, s.modelCaller, s.logger)

	s.HistoryCompactor = &HistoryCompactor{}

	s.Inbox = control.New(s.runState)

	s.StopPolicy = &stopPolicy.NoToolFinish{}

	s.Reviewer = &reflection.Off{} // need to test the judge as well.

	s.Auditor = audit.NewRecorder(defaults.NoIdentity{}, defaults.ZeroCost{}, s.StopPolicy.Label()) // right now the stop label is fixed.

	s.Transcript = transcript.New(s.logger, slog.LevelInfo) // again level is hardcoded also why have we named logger as transcript ?
}

func TestEngineSuite(t *testing.T) {
	suite.Run(t, new(EngineRunTestSuite))
}

// First test
func (s *EngineRunTestSuite) TestAnthropicModelCalling() {

	msgs := []*schema.Message{
		{
			Role:    schema.User,
			Content: "What is the capital of France?",
		},
		{
			Role:    schema.User,
			Content: "What is claude code ? Ans in 4 words not more not less",
		},
	}

	response, err := s.modelCaller.Call(context.Background(), s.Model, msgs)
	s.NoError(err)
	s.T().Log("the response is :", response)

}

// Helpers
func modelSays(text string) scripts.Step {
	return scripts.Step{
		Content: text,
	}
}

func buildRunState() *runState.Run {

	runSettings := runState.Settings{
		MaxIterations: 4,
		Temperature:   0.5,
	}

	// run state is needed even for calling the model
	runState := runState.New(runSettings)

	return runState
}

// History Compactor
type HistoryCompactor struct {
	count int
}

func (h *HistoryCompactor) Compact(msgs []*schema.Message) []*schema.Message {
	h.count = len(msgs)
	return msgs
}

// No Temperature Options Builder
type TestOptionBuilder struct{}

func (tob TestOptionBuilder) Build(temperature float32) []model.Option {
	return []model.Option{}
}

func buildModelCaller(runState *runState.Run, logger *slog.Logger, loopConfig config.Config) *modelcaller.Caller {

	// Model calls: retries, timeouts, streaming.
	var options modelcall.OptionsBuilder = TestOptionBuilder{}

	cfg := loopConfig // using a default config here loop config is required by the engine ???

	if cfg.CallOptions != nil {
		options = cfg.CallOptions
	}

	var classifier modelcall.ErrorClassifier = defaults.Classifier{}

	if cfg.ErrorClassifier != nil {
		classifier = cfg.ErrorClassifier
	}

	modelCaller := modelcall.New(modelcall.Timing{
		IterationTimeout:         cfg.IterationTimeout,
		DecoupleIterationTimeout: !cfg.DisableIterationTimeoutDecoupling,
		IdleChunkTimeout:         5 * time.Second,
		RetryAttempts:            cfg.RetryMaxAttempts,
		Streaming:                !cfg.DisableStreaming,
	}, runState, options, classifier, logger, runState)

	return modelCaller
}

type Sink struct {
	events []event.Event
}

func (sk *Sink) Write(evt event.Event) {
	sk.events = append(sk.events, evt)
}

func (s *EngineRunTestSuite) buildToolDispatcher(runState *runState.Run, Sink *Sink, llm model.ToolCallingChatModel, modelCaller *modelcaller.Caller, logger *slog.Logger) *dispatch.Dispatcher {

	toolExec := mockToolExec.NewToolExecutor(s.T())

	pauseHandlers := map[string]pause.Handler{}

	em := emitter.New(emitter.Options{
		Buffer:       64,
		StreamEvents: true,
		DoneGrace:    2 * time.Second,
	}, Sink, runState, runState, logger)

	inbox := control.New(runState)

	finish := engine.NewFinisher(runState, em, logger)

	tools, err := loop.NewToolInfo("hello", "says hello", nil)
	s.Require().NoError(err)

	toolDispatcher := dispatch.New(dispatch.Deps{ // Has a solvable design smell !
		Executor: toolExec,
		Handlers: pauseHandlers,
		Emitter:  em,
		History:  runState,
		Caller:   modelCaller,
		Replies:  inbox,
		Ender:    finish,
		Model:    llm,
		Tools:    []*schema.ToolInfo{tools},
		Logger:   logger,
	})

	return toolDispatcher
}
