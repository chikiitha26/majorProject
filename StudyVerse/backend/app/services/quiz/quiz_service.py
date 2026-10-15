def generate_quiz(chunks, number_of_questions=5):
    """
    Temporary quiz generator.
    Later this will call OpenAI.
    """

    quiz = []

    for i in range(min(number_of_questions, len(chunks))):

        quiz.append({
            "question": f"What is discussed in section {i+1}?",
            "options": [
                "Option A",
                "Option B",
                "Option C",
                "Option D"
            ],
            "answer": "Option A",
            "source": chunks[i]
        })

    return quiz